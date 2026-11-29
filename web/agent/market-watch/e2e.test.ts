import { readFileSync } from 'node:fs';
import { Connection, Keypair, PublicKey, sendAndConfirmTransaction } from '@solana/web3.js';
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fetchAgentPolicy, fetchPricePoints, fetchProduct } from '../../lib/accounts';
import { productPda } from '../../lib/pda';
import { getReadonlyProgram } from '../../lib/program';
import { buildBuy } from '../../lib/tx';
import type { WatchEntry } from '../types';
import type { match } from './match';
import { toBaseUnits } from './policy';
import { precheckRunNow, runTick, verifyRunNow } from './run';

// Tests never reach Supabase: the run log and evidence store are stubbed for the whole file.
vi.mock('../log', () => ({ logRun: async () => null, putEvidence: async () => null, evidenceBaseUrl: () => null }));

describe('verifyRunNow', () => {
  const kp = nacl.sign.keyPair();
  const authority = new PublicKey(kp.publicKey);
  const NOW = 1_800_000_000;
  const sign = (msg: string, secretKey = kp.secretKey) =>
    bs58.encode(nacl.sign.detached(new TextEncoder().encode(msg), secretKey));
  const msg = (ts: number) => `axios-run-now:${ts}`;

  it('accepts a fresh message signed by the authority', () => {
    expect(verifyRunNow(msg(NOW), sign(msg(NOW)), authority, NOW)).toEqual({ ok: true });
    expect(verifyRunNow(msg(NOW - 120), sign(msg(NOW - 120)), authority, NOW)).toEqual({ ok: true });
  });

  it('rejects a timestamp 121 s old or 121 s ahead', () => {
    expect(verifyRunNow(msg(NOW - 121), sign(msg(NOW - 121)), authority, NOW).ok).toBe(false);
    expect(verifyRunNow(msg(NOW + 121), sign(msg(NOW + 121)), authority, NOW).ok).toBe(false);
  });

  it('rejects a signature from another key', () => {
    expect(verifyRunNow(msg(NOW), sign(msg(NOW), nacl.sign.keyPair().secretKey), authority, NOW).ok).toBe(false);
  });

  it('rejects a malformed message', () => {
    expect(verifyRunNow('axios-run-now:abc', sign('axios-run-now:abc'), authority, NOW).ok).toBe(false);
  });

  it('rejects one flipped signature byte', () => {
    const sig = nacl.sign.detached(new TextEncoder().encode(msg(NOW)), kp.secretKey);
    sig[10] ^= 1;
    expect(verifyRunNow(msg(NOW), bs58.encode(sig), authority, NOW).ok).toBe(false);
  });

  it('rejects a non-base58 or short signature without throwing', () => {
    expect(verifyRunNow(msg(NOW), '0OIl+/', authority, NOW).ok).toBe(false);
    expect(verifyRunNow(msg(NOW), 'x', authority, NOW).ok).toBe(false);
  });

  it('prechecks format, window and length without the authority', () => {
    expect(precheckRunNow(msg(NOW), bs58.encode(new Uint8Array(64)), NOW).ok).toBe(true);
    expect(precheckRunNow('axios-run-now:1', 'x', NOW).ok).toBe(false);
    expect(precheckRunNow(msg(NOW - 121), sign(msg(NOW - 121)), NOW).ok).toBe(false);
  });
});

describe('runTick deadline', () => {
  it('turns a hung match into a timed-out skip row instead of hanging the tick', async () => {
    vi.useFakeTimers();
    vi.stubEnv('NEXT_PUBLIC_RPC_URL', 'http://127.0.0.1:1'); // never reached: the row fails before any chain read
    vi.stubEnv('NEXT_PUBLIC_MERCHANT', Keypair.generate().publicKey.toBase58());
    vi.stubEnv('FIRECRAWL_API_KEY', '');
    vi.stubEnv('MARKET_WATCH_KEYPAIR', '');
    try {
      const pending = runTick({
        entries: [{ sku: 'CAMKIT-01', url: '/mock/store', kind: 'own_channel' }],
        matcher: () => new Promise(() => {}),
      });
      await vi.advanceTimersByTimeAsync(35_000);
      const res = await pending;
      expect(res.ok, res.error).toBe(true);
      expect(res.runs).toHaveLength(1);
      expect(res.runs[0].action).toBe('skip');
      expect(res.runs[0].decision.reasons[0]).toMatch(/^error: match timed out/);
      expect(res.runs[0].evidence_hash).toBeTruthy(); // the scrape finished, so its evidence is kept
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });
});

// Needs a fresh `pnpm localnet` (setup: CAMKIT-01 at 20 / 2000 bps / 600 s, agent 2000 bps / 60 s). Rerunning on the
// same validator hits the cooldown or D17 "already recorded": restart it between runs.
describe.skipIf(!process.env.AXIOS_E2E)('localnet e2e', () => {
  beforeAll(() => {
    process.loadEnvFile('.env.local');
    delete process.env.FIRECRAWL_API_KEY; // mock pages only, never Firecrawl
  });

  // Stands in for the LLM: same item for the store and rival kits, not for the body-only listing.
  const stubMatcher: typeof match = async ({ scrape }) => {
    const bodyOnly = /body only/i.test(scrape.extracted.bundle);
    return {
      same_item: !bodyOnly,
      confidence: 0.95,
      reasons: [bodyOnly ? 'body only, not the 2-lens kit' : 'same model, bundle, condition and seller'],
      observed_base_units: Number(toBaseUnits(scrape.extracted.price)),
    };
  };

  it('attests the own-channel drop, skips the default store, proposes the rival kit, skips body-only', { timeout: 120_000 }, async () => {
    const connection = new Connection(process.env.NEXT_PUBLIC_RPC_URL!, 'confirmed');
    const program = getReadonlyProgram(connection);
    const merchant = new PublicKey(process.env.NEXT_PUBLIC_MERCHANT!);
    const [product] = productPda(merchant, 'CAMKIT-01');
    const agent = Keypair.fromSecretKey(bs58.decode(process.env.MARKET_WATCH_KEYPAIR!));
    const buyer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync('../.keys/buyer1.json', 'utf8'))));

    const before = (await fetchProduct(program, product))!;
    const policyBefore = (await fetchAgentPolicy(program, merchant, agent.publicKey))!;
    expect(before.price.toNumber()).toBe(20_000_000);

    await sendAndConfirmTransaction(connection, await buildBuy({ program, buyer: buyer.publicKey, product }), [buyer], {
      commitment: 'confirmed',
    });

    const entries: WatchEntry[] = [
      { sku: 'CAMKIT-01', url: '/mock/store?price=17', kind: 'own_channel' },
      { sku: 'CAMKIT-01', url: '/mock/store', kind: 'own_channel' },
      { sku: 'CAMKIT-01', url: '/mock/rival', kind: 'competitor' },
      { sku: 'CAMKIT-01', url: '/mock/rival?listing=body-only', kind: 'competitor' },
    ];
    const res = await runTick({ entries, matcher: stubMatcher, secondMatcher: stubMatcher });
    expect(res.ok, res.error).toBe(true);
    const [attested, store, rival, bodyOnly] = res.runs;

    expect(attested.action, JSON.stringify(attested.decision)).toBe('attest');
    expect(attested.tx_sig).toBeTruthy();
    const points = await fetchPricePoints(program, product);
    const point = points.find((p) => p.account.index.eq(before.pointCount))!.account;
    expect(Object.keys(point.source)).toEqual(['oracle']);
    expect(point.price.toNumber()).toBe(17_000_000);
    expect(Buffer.from(point.evidence).toString('hex')).toBe(attested.evidence_hash);

    expect(store.action).toBe('skip');
    expect(store.decision.reasons.join(' ')).toContain('not below the checkout price');

    expect(rival.action).toBe('propose');
    expect(rival.decision.proposal).toMatchObject({ new_price: 15_000_000, exposure: 4_000_000, receipts_affected: 1 });

    expect(bodyOnly.action).toBe('skip');

    const after = (await fetchProduct(program, product))!;
    const policyAfter = (await fetchAgentPolicy(program, merchant, agent.publicKey))!;
    expect(after.price.toNumber()).toBe(20_000_000);
    expect(after.pointCount.toNumber()).toBe(before.pointCount.toNumber() + 1); // the proposal created no point
    expect(policyAfter.attestCount.toNumber()).toBe(policyBefore.attestCount.toNumber() + 1);
  });
});
