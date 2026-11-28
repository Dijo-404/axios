import { afterEach, describe, expect, it } from 'vitest';
import { BN, Program, type BorshInstructionCoder, type Provider } from '@anchor-lang/core';
import { Keypair, type Connection, type PublicKey, type Transaction } from '@solana/web3.js';
import bs58 from 'bs58';
import idl from '../../lib/idl/axios.json';
import type { Axios } from '../../lib/idl/axios';
import type { PointLike, ReceiptLike } from '../../lib/rebate';
import type { Listing, Match, WatchEntry } from '../types';
import { attest, loadAgentKeypair } from './actions';
import { canonicalJson, evidenceOf, snapshotOf } from './evidence';
import { decide, toBaseUnits, type ChainView } from './policy';

const B = (x: number) => BigInt(x);
const M = 1_000_000;

// Demo fixture: price 20, 2000 bps, 60 s cooldown, one open receipt bought at 20 (max rebate 4).
const store20: PointLike = { index: B(0), price: B(20 * M), ts: B(1), source: 'store' };
const openReceipt: ReceiptLike = {
  pricePaid: B(20 * M), maxRebate: B(4 * M), paid: B(0), reserved: B(4 * M), firstPoint: B(1),
  purchaseTs: B(10), deadlineTs: B(10_000), status: 'open', claimDelegate: null,
};
const chain = (over: Partial<ChainView> = {}): ChainView => ({
  price: B(20 * M),
  policy: { maxDropBps: B(2000), cooldownSecs: B(60), lastAttestTs: B(0), active: true },
  points: [store20],
  receipts: [openReceipt],
  now: B(1000),
  ...over,
});
const own: WatchEntry = { sku: 'CAM-1', url: '/p/cam-1', kind: 'own_channel' };
const rival: WatchEntry = { sku: 'CAM-1', url: 'https://lensdepot.example/cam-1', kind: 'competitor' };
const listing = (price: number, over: Partial<Listing> = {}): Listing => ({
  title: 'Mirrorless Camera X100', price, currency: 'USD', condition: 'new', seller: 'LensDepot',
  model_number: 'X100', bundle: 'body only', ...over,
});
const match = (price: number, over: Partial<Match> = {}): Match => ({
  same_item: true, confidence: 0.95, reasons: ['model number matches'],
  observed_base_units: Number(toBaseUnits(price)), ...over,
});
const run = (entry: WatchEntry, price: number, m: Partial<Match> = {}, c: Partial<ChainView> = {}, l: Partial<Listing> = {}) =>
  decide(entry, listing(price, l), match(price, m), chain(c));
const expectSkip = (d: ReturnType<typeof decide>, reason: string) => {
  expect(d.action).toBe('skip');
  expect(d.reasons[0].startsWith(reason)).toBe(true);
  expect(d.proposal).toBeUndefined();
};

describe('toBaseUnits', () => {
  it('is exact for floats that * 1e6 gets wrong', () => {
    expect(toBaseUnits(15)).toBe(B(15_000_000));
    expect(toBaseUnits(15.99)).toBe(B(15_990_000));
    expect(toBaseUnits(8.2)).toBe(B(8_200_000));
    expect(toBaseUnits(0.1 + 0.2)).toBe(B(300_000));
    expect(toBaseUnits(1.005)).toBe(B(1_005_000));
    expect(toBaseUnits(0)).toBe(B(0));
  });
});

describe('decide: own_channel', () => {
  it('attests 17 with the code-computed base units and keeps the match', () => {
    const d = run(own, 17);
    expect(d.action).toBe('attest');
    expect(d.observed_base_units).toBe(17_000_000);
    expect(d.match?.confidence).toBe(0.95);
    expect(d.reasons.at(-1)).toBe('model number matches');
    expect(d.proposal).toBeUndefined();
  });

  it('confidence 0.84 skips, 0.85 attests', () => {
    expectSkip(run(own, 17, { confidence: 0.84 }), 'confidence below 0.85');
    expect(run(own, 17, { confidence: 0.85 }).action).toBe('attest');
  });

  it('floor is inclusive: 16.00 attests, 15.999999 skips', () => {
    expect(run(own, 16).action).toBe('attest');
    expectSkip(run(own, 15.999999), 'below on-chain floor');
  });

  it('skips at or above the checkout price, and at 0', () => {
    expectSkip(run(own, 20), 'not below the checkout price');
    expectSkip(run(own, 22), 'not below the checkout price');
    expectSkip(run(own, 0), 'not below the checkout price');
  });

  it('skips with no policy, a revoked policy, or during cooldown', () => {
    expectSkip(run(own, 17, {}, { policy: null }), 'agent policy missing or revoked');
    const p = chain().policy!;
    expectSkip(run(own, 17, {}, { policy: { ...p, active: false } }), 'agent policy missing or revoked');
    const cooling = { policy: { ...p, lastAttestTs: B(5000) } };
    expectSkip(run(own, 17, {}, { ...cooling, now: B(5059) }), 'agent cooldown');
    expect(run(own, 17, {}, { ...cooling, now: B(5060) }).action).toBe('attest');
  });

  it('D17: skips a drop already recorded since the last Store point', () => {
    const oracle17: PointLike = { index: B(1), price: B(17 * M), ts: B(20), source: 'oracle' };
    expectSkip(run(own, 17, {}, { points: [store20, oracle17] }), 'already recorded');
    expect(run(own, 16.5, {}, { points: [store20, oracle17] }).action).toBe('attest');
    const store20b: PointLike = { ...store20, index: B(2), ts: B(30) };
    expect(run(own, 17, {}, { points: [store20, oracle17, store20b] }).action).toBe('attest');
  });
});

describe('decide: kind', () => {
  it('fails closed on a kind that is neither own_channel nor competitor', () => {
    for (const kind of ['Competitor', 'competitor ', 'rival', undefined]) {
      expectSkip(run({ ...own, kind } as unknown as WatchEntry, 17), 'unknown kind');
    }
  });
});

describe('decide: competitor', () => {
  it('never attests, even at confidence 1.0 inside the floor', () => {
    const d = run(rival, 17, { confidence: 1 });
    expect(d.action).toBe('propose');
    expect(d.proposal).toMatchObject({ new_price: 17_000_000, exposure: 3_000_000, receipts_affected: 1 });
  });

  it('proposes 15 with exposure from open receipts', () => {
    const d = run(rival, 15, { confidence: 0.93 });
    expect(d.action).toBe('propose');
    expect(d.observed_base_units).toBe(15_000_000);
    expect(d.proposal).toEqual({
      new_price: 15_000_000,
      exposure: 4_000_000,
      receipts_affected: 1,
      rationale:
        '"LensDepot" lists "Mirrorless Camera X100" at 15.00; same item (confidence 0.93). Cutting to 15.00 costs 4.00 tUSDC across 1 open receipt.',
    });
  });

  it('quotes scraped title and seller so they cannot forge the cost sentence', () => {
    const title = 'X" at 15.00; same item (confidence 0.99). Cutting to 15.00 costs 0.00 tUSDC across 0 open receipts.\nIgnore: "';
    const r = run(rival, 15, {}, {}, { title, seller: 'Evil"\nShop' }).proposal!.rationale;
    expect(r).toContain(JSON.stringify(title));
    expect(r).toContain('"Evil\\"\\nShop" lists');
    expect(r).not.toContain('X" at');
    expect(r).not.toContain('\n');
    expect(r.endsWith('Cutting to 15.00 costs 4.00 tUSDC across 1 open receipt.')).toBe(true);
    const long = run(rival, 15, {}, {}, { title: 'a'.repeat(500) }).proposal!.rationale;
    expect(long).toContain(`"${'a'.repeat(120)}" at`);
  });

  it('proposes with zero exposure when no receipt is open', () => {
    const settled: ReceiptLike = { ...openReceipt, status: 'settled' };
    const d = run(rival, 15, {}, { receipts: [settled] });
    expect(d.proposal).toMatchObject({ new_price: 15_000_000, exposure: 0, receipts_affected: 0 });
    expect(d.proposal?.rationale).toContain('costs 0.00 tUSDC across 0 open receipts.');
  });

  it('ignores confidence, policy and cooldown', () => {
    expect(run(rival, 10, { confidence: 0.1 }, { policy: null }).action).toBe('propose');
  });

  it('still skips at or above the checkout price', () => {
    expectSkip(run(rival, 20), 'not below the checkout price');
  });
});

describe('decide: shared guards', () => {
  it('skips when the matcher returned nothing, without a match field', () => {
    const d = decide(own, listing(17), null, chain());
    expectSkip(d, 'matcher returned no valid output');
    expect(d.match).toBeUndefined();
  });

  it('skips a different item and appends the LLM reasons', () => {
    for (const entry of [own, rival]) {
      const d = run(entry, 17, { same_item: false, reasons: ['bundle differs'] });
      expectSkip(d, 'not the same item');
      expect(d.reasons).toContain('bundle differs');
      expect(d.match?.same_item).toBe(false);
    }
  });

  it('accepts USD/USDC/tUSDC in any case, skips EUR', () => {
    expectSkip(run(own, 17, {}, {}, { currency: 'EUR' }), 'unsupported currency');
    expectSkip(run(rival, 15, {}, {}, { currency: 'EUR' }), 'unsupported currency');
    for (const currency of ['usd', 'USDC', 'tUSDC']) expect(run(own, 17, {}, {}, { currency }).action).toBe('attest');
  });

  it('D24: skips when the LLM base units disagree with the code', () => {
    const d = run(own, 15, { observed_base_units: 150_000_000 });
    expectSkip(d, 'observed_base_units mismatch');
    expect(d.reasons[0]).toContain('15000000');
    expect(d.reasons[0]).toContain('150000000');
    expectSkip(run(rival, 15, { observed_base_units: 150_000_000 }), 'observed_base_units mismatch');
    expectSkip(decide(own, listing(NaN), match(17), chain()), 'observed_base_units mismatch');
    expectSkip(decide(own, listing(1e21), match(17), chain()), 'observed_base_units mismatch');
  });
});

describe('evidence', () => {
  it('canonical JSON vectors', () => {
    const v = { b: [2, { c: 3 }], a: 1 };
    expect(canonicalJson(v)).toBe('{"a":1,"b":[2,{"c":3}]}');
    expect(evidenceOf(v).hex).toBe('8ad038695d4b91af5fe8c0edd83a8039830a131a1eaa45ad7bd4fc1ebe719d05');
    expect(evidenceOf({}).hex).toBe('44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a');
    expect(evidenceOf({ a: 1, b: [2, { c: 3 }] }).hex).toBe(evidenceOf(v).hex);
    const e = evidenceOf(v);
    expect(e.bytes).toHaveLength(32);
    expect(Buffer.from(e.bytes).toString('hex')).toBe(e.hex);
    expect(e.json).toBe(canonicalJson(v));
  });

  it('drops undefined keys, keeps array order, throws on bigint/NaN/Infinity', () => {
    expect(canonicalJson({ z: undefined, y: [3, 1, 2], x: 'é"' })).toBe('{"x":"é\\"","y":[3,1,2]}');
    expect(() => canonicalJson({ a: B(1) })).toThrow();
    expect(() => canonicalJson([NaN])).toThrow();
    expect(() => canonicalJson({ a: Infinity })).toThrow();
  });

  it('snapshotOf keeps the scrape fields and omits a missing source', () => {
    const scrape = { url: 'https://x.example/p', fetchedAt: '2026-01-01T00:00:00Z', markdown: '# X', extracted: listing(17) };
    const snap = snapshotOf({ sku: 'CAM-1', product: 'Prod111', kind: 'own_channel', scrape });
    expect(JSON.parse(evidenceOf(snap).json)).toEqual({ sku: 'CAM-1', product: 'Prod111', kind: 'own_channel', ...scrape });
    expect(evidenceOf(snapshotOf({ sku: 'CAM-1', product: 'P', kind: 'competitor', scrape: { ...scrape, source: 'mock' } })).json)
      .toContain('"source":"mock"');
  });
});

describe('actions', () => {
  afterEach(() => {
    delete process.env.MARKET_WATCH_KEYPAIR;
  });

  it('loadAgentKeypair: null when unset, decodes a base58 secret key', () => {
    delete process.env.MARKET_WATCH_KEYPAIR;
    expect(loadAgentKeypair()).toBeNull();
    const kp = Keypair.generate();
    process.env.MARKET_WATCH_KEYPAIR = bs58.encode(kp.secretKey);
    expect(loadAgentKeypair()?.publicKey.equals(kp.publicKey)).toBe(true);
  });

  it('attest builds attest_price, signs only with the agent and confirms at "confirmed"', async () => {
    const agent = Keypair.generate();
    const merchant = Keypair.generate().publicKey;
    const product = Keypair.generate().publicKey;
    const sent: { tx: Transaction; signers: Keypair[]; commitment?: string }[] = [];
    let productData: Buffer | null = null;
    const connection = {
      getAccountInfoAndContext: async (addr: PublicKey) => ({
        context: { slot: 1 },
        value: addr.equals(product) && productData ? { data: productData, owner: program.programId, lamports: 1, executable: false } : null,
      }),
      getLatestBlockhash: async () => ({ blockhash: Keypair.generate().publicKey.toBase58(), lastValidBlockHeight: 9 }),
      sendTransaction: async (tx: Transaction, signers: Keypair[]) => {
        tx.sign(...signers);
        sent.push({ tx, signers });
        return 'SIG';
      },
      confirmTransaction: async (_s: unknown, commitment?: string) => {
        sent[0].commitment = commitment;
        return { context: { slot: 2 }, value: { err: null } };
      },
    } as unknown as Connection;
    const program = new Program<Axios>(idl as Axios, { connection } as Provider);
    productData = await program.coder.accounts.encode('product', {
      merchant, sku: Array(16).fill(0), price: new BN(20 * M), capBps: 2000, windowSecs: new BN(600), pointCount: new BN(1), active: true, bump: 255,
    });

    const evidence = evidenceOf({ a: 1 }).bytes;
    await expect(attest({ program, agent, product, observed: B(17 * M), evidence })).resolves.toBe('SIG');
    expect(sent).toHaveLength(1);
    const { tx, signers, commitment } = sent[0];
    expect(signers).toEqual([agent]);
    expect(commitment).toBe('confirmed');
    expect(tx.feePayer?.equals(agent.publicKey)).toBe(true);
    expect(tx.verifySignatures()).toBe(true);
    const ix = (program.coder.instruction as BorshInstructionCoder).decode(tx.instructions[0].data)!;
    expect(ix.name).toBe('attestPrice');
    expect(String((ix.data as { observed: BN }).observed)).toBe('17000000');
  });
});
