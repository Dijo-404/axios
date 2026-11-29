// Market Watch runner: one tick = scrape -> match -> decide -> act -> log, for every watchlist entry.
// Entry points: /api/agent/tick (cron), /api/agent/run-now (merchant-signed), and `pnpm agent` (CLI at the bottom).
// Server only: pulls in the agent key (actions.ts) and the Supabase service role key (log.ts).
import { Connection, PublicKey, type Keypair } from '@solana/web3.js';
import type { Program } from '@anchor-lang/core';
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import {
  fetchAgentPolicy,
  fetchMerchant,
  fetchVaultAmount,
  fetchPricePoints,
  fetchProduct,
  fetchReceiptsByProduct,
  toPointLike,
  toReceiptLike,
} from '../../lib/accounts';
import type { Axios } from '../../lib/idl/axios';
import { productPda } from '../../lib/pda';
import { getReadonlyProgram } from '../../lib/program';
import { rebateCost } from '../../lib/rebate';
import { evidenceBaseUrl, logRun, putEvidence } from '../log';
import { PRODUCT_SPECS } from '../mock-listings';
import { Watchlist, type AgentRun, type Decision, type Match, type MatchTools, type RunsResponse, type ScrapeResult, type WatchEntry } from '../types';
import watchlist from '../watchlist.json';
import { attest, loadAgentKeypair } from './actions';
import { evidenceOf, snapshotOf } from './evidence';
import { guard, exposureLimits, trace, type ExposureLimits } from './guards';
import { match, type MatchInput } from './match';
import { decide, type ChainView } from './policy';
import { resolveUrl, scrape } from './scrape';
import { serverRpcUrl } from "../../lib/rpc";

export interface TickDeps {
  entries: WatchEntry[];
  matcher: typeof match;
  /** The independent second judgment, run only on the attest path. Default: match() with variant 'second' (LLM_SECOND_MODEL). */
  secondMatcher: typeof match;
  now: () => bigint;
}

type P = Program<Axios>;
const RUN_NOW = /^axios-run-now:(\d{1,12})$/;
const RUN_NOW_MAX_SKEW_SECS = 120;
// Scrape + match must finish this far into the tick, leaving room under the routes' maxDuration = 60 for settle.
const PREPARE_BUDGET_MS = 35_000;
// The second opinion runs during settle: keep it short so an attest still lands under maxDuration.
const SECOND_OPINION_BUDGET_MS = 15_000;

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Rejects once `deadline` (ms epoch) passes. shortcut: the late call is abandoned, not aborted, so its credits are still spent; pass an AbortSignal through opts.fetch if that matters. */
function before<T>(work: Promise<T>, deadline: number, what: string, budgetMs = PREPARE_BUDGET_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out (${budgetMs / 1000} s budget)`)), Math.max(0, deadline - Date.now()));
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

/** Read-only lookups for the LLM. Amounts leave as Numbers (base units); the SKU must be in the catalog. */
function readTools(program: P, merchant: PublicKey, now: () => bigint): MatchTools {
  const productOf = (sku: string) => {
    if (!PRODUCT_SPECS[sku]) throw new Error(`unknown sku ${JSON.stringify(sku)}`);
    return productPda(merchant, sku, program.programId)[0];
  };
  return {
    async getProduct(sku) {
      const p = await fetchProduct(program, productOf(sku));
      if (!p) throw new Error(`product ${sku} is not listed`);
      return {
        sku,
        spec: PRODUCT_SPECS[sku],
        price: Number(p.price.toString()),
        cap_bps: p.capBps,
        window_secs: Number(p.windowSecs.toString()),
        active: p.active,
        point_count: Number(p.pointCount.toString()),
      };
    },
    async getPriceHistory(sku) {
      const points = await fetchPricePoints(program, productOf(sku));
      return points.map(({ account }) => {
        const p = toPointLike(account);
        return { index: Number(p.index), price: Number(p.price), ts: Number(p.ts), source: p.source };
      });
    },
    async getExposure(sku, candidatePrice) {
      const receipts = await fetchReceiptsByProduct(program, productOf(sku));
      const open = receipts.map((r) => toReceiptLike(r.account)).filter((r) => r.status === 'open');
      const { cost, receiptsAffected } = rebateCost(BigInt(candidatePrice), open, now());
      return { candidate_price: candidatePrice, cost: Number(cost), receipts_affected: receiptsAffected };
    },
  };
}

async function chainView(program: P, merchant: PublicKey, agent: Keypair | null, product: PublicKey, now: bigint): Promise<ChainView> {
  const [prod, policy, points, receipts, available] = await Promise.all([
    fetchProduct(program, product),
    agent ? fetchAgentPolicy(program, merchant, agent.publicKey) : null,
    fetchPricePoints(program, product),
    fetchReceiptsByProduct(program, product),
    // Unknown balance stays undefined: the exposure breaker then refuses to act (fails closed).
    Promise.all([fetchVaultAmount(program, merchant), fetchMerchant(program, merchant)]).then(
      ([vault, m]) => (m ? vault - BigInt(m.reserved.toString()) : undefined),
      () => undefined,
    ),
  ]);
  if (!prod) throw new Error(`product ${product.toBase58()} is not listed`);
  return {
    price: BigInt(prod.price.toString()),
    policy: policy && {
      maxDropBps: BigInt(policy.maxDropBps),
      cooldownSecs: BigInt(policy.cooldownSecs.toString()),
      lastAttestTs: BigInt(policy.lastAttestTs.toString()),
      active: policy.active,
    },
    points: points.map((p) => toPointLike(p.account)),
    receipts: receipts.map((r) => toReceiptLike(r.account)),
    now,
    available: available === undefined ? undefined : available < BigInt(0) ? BigInt(0) : available,
  };
}

interface Prepared {
  entry: WatchEntry;
  product: PublicKey;
  scrape?: ScrapeResult;
  match?: Match | null;
  error?: unknown;
}

export async function runTick(deps: Partial<TickDeps> = {}): Promise<RunsResponse> {
  try {
    const entries = Watchlist.parse(deps.entries ?? watchlist);
    const matcher = deps.matcher ?? match;
    const now = deps.now ?? (() => BigInt(Math.floor(Date.now() / 1000)));
    const secondMatcher = deps.secondMatcher ?? ((input, t) => match(input, t, { variant: 'second' }));
    const limits = exposureLimits();

    const connection = new Connection(serverRpcUrl(), 'confirmed');
    const program = getReadonlyProgram(connection);
    const merchant = new PublicKey(env('NEXT_PUBLIC_MERCHANT')); // the Merchant PDA (D7)
    const agent = loadAgentKeypair();
    const tools = readTools(program, merchant, now);
    // A bad SKU is a config error: it fails the whole tick instead of becoming a row.
    const products = entries.map((e) => productPda(merchant, e.sku, program.programId)[0]);

    // Scrape and match in parallel; every failure, a slow one included, stays on its own entry.
    const deadline = Date.now() + PREPARE_BUDGET_MS;
    const prepared = await Promise.all(
      entries.map(async (entry, i): Promise<Prepared> => {
        const p: Prepared = { entry, product: products[i] };
        try {
          p.scrape = await before(scrape(entry), deadline, 'scrape');
          const spec = PRODUCT_SPECS[entry.sku];
          if (!spec) throw new Error(`no product spec for ${entry.sku}`);
          p.match = await before(matcher({ spec, scrape: p.scrape, kind: entry.kind }, tools), deadline, 'match');
        } catch (e) {
          p.error = e;
        }
        return p;
      }),
    );

    // Decide and act strictly one entry at a time with a fresh ChainView: two attests in parallel would race for
    // the same PricePoint index, and the D17 guard must see the point the previous entry just created.
    const runs: AgentRun[] = [];
    for (const p of prepared) {
      const row = await settle(p, program, merchant, agent, now, { tools, limits, secondMatcher });
      runs.push((await logRun(row)) ?? row);
    }
    return { ok: true, runs, evidenceBaseUrl: evidenceBaseUrl() };
  } catch (e) {
    return { ok: false, runs: [], error: errMsg(e) };
  }
}

interface GuardDeps { tools: MatchTools; limits: ExposureLimits; secondMatcher: typeof match }

async function settle(
  p: Prepared,
  program: P,
  merchant: PublicKey,
  agent: Keypair | null,
  now: () => bigint,
  gd: GuardDeps,
): Promise<AgentRun> {
  const product = p.product.toBase58();
  const base = {
    product,
    url: p.scrape?.url ?? resolveUrl(p.entry.url),
    kind: p.entry.kind,
    extracted: p.scrape?.extracted ?? null,
  };
  let evidence: ReturnType<typeof evidenceOf> | null = null;
  let chain: ChainView | null = null;
  let guarded: Decision | null = null;
  try {
    if (p.scrape) {
      // Uploaded before anything can fail, so every row with an evidence_hash has its file.
      evidence = evidenceOf(snapshotOf({ sku: p.entry.sku, product, kind: p.entry.kind, scrape: p.scrape }));
      await putEvidence(evidence.hex, evidence.json);
    }
    if (p.error !== undefined) throw p.error;
    chain = await chainView(program, merchant, agent, p.product, now());
    const input: MatchInput = { spec: PRODUCT_SPECS[p.entry.sku], scrape: p.scrape!, kind: p.entry.kind };
    const decision = (guarded = await guard(decide(p.entry, p.scrape!.extracted, p.match ?? null, chain), {
      entry: p.entry,
      scrape: p.scrape,
      match: p.match ?? null,
      chain,
      limits: gd.limits,
      secondOpinion: () =>
        before(gd.secondMatcher(input, gd.tools), Date.now() + SECOND_OPINION_BUDGET_MS, 'second opinion', SECOND_OPINION_BUDGET_MS),
    }));
    let tx_sig: string | null = null;
    if (decision.action === 'attest') {
      // decide() attests only with a policy, which is only fetched when the key is loaded.
      if (!agent) throw new Error('MARKET_WATCH_KEYPAIR is not set');
      tx_sig = await attest({
        program,
        agent,
        product: p.product,
        observed: BigInt(decision.observed_base_units!),
        evidence: evidence!.bytes,
      });
    }
    return { ...base, decision, action: decision.action, evidence_hash: evidence!.hex, tx_sig };
  } catch (e) {
    return {
      ...base,
      decision: {
        action: 'skip',
        reasons: [`error: ${errMsg(e)}`],
        ...(p.match ? { match: p.match } : {}),
        // An attest that failed on send keeps the trace that let it through.
        guardrails: guarded?.guardrails ?? trace({ entry: p.entry, scrape: p.scrape, match: p.match ?? null, chain }, null),
      },
      action: 'skip',
      evidence_hash: evidence?.hex ?? null,
      tx_sig: null,
    };
  }
}

/** The checks of verifyRunNow that need no authority (format, 120 s window, 64-byte signature), so run-now can reject before any RPC read. Never throws. */
export function precheckRunNow(
  message: string,
  signatureB58: string,
  nowSecs: number,
): { ok: true; sig: Uint8Array } | { ok: false; error: string } {
  try {
    const m = RUN_NOW.exec(message);
    if (!m) return { ok: false, error: 'message must be axios-run-now:<unix_ts>' };
    if (Math.abs(nowSecs - Number(m[1])) > RUN_NOW_MAX_SKEW_SECS) return { ok: false, error: 'message timestamp is not within 120 s' };
    const sig = bs58.decode(signatureB58);
    if (sig.length !== 64) return { ok: false, error: 'signature must be 64 bytes' };
    return { ok: true, sig };
  } catch (e) {
    return { ok: false, error: `invalid signature: ${errMsg(e)}` };
  }
}

/**
 * Checks a run-now request: `axios-run-now:<unix_ts>` within 120 s, signed (raw UTF-8, no prefix) by `authority`. Never throws.
 * Used signatures are not tracked: a holder of a fresh one can replay it for a full tick (credits) on every request in
 * the window, accepted per #42 since getting one needs the merchant's wallet or traffic.
 */
export function verifyRunNow(
  message: string,
  signatureB58: string,
  authority: PublicKey,
  nowSecs: number,
): { ok: true } | { ok: false; error: string } {
  const pre = precheckRunNow(message, signatureB58, nowSecs);
  if (!pre.ok) return pre;
  try {
    if (!nacl.sign.detached.verify(new TextEncoder().encode(message), pre.sig, authority.toBytes())) {
      return { ok: false, error: 'signature is not from the merchant authority' };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `invalid signature: ${errMsg(e)}` };
  }
}

// CLI: `pnpm agent` (cwd web/) runs one tick in-process; `pnpm agent --remote <baseUrl>` POSTs to a deployed tick route.
// Detected via argv, not import.meta: tsx may compile this file as CJS.
if (process.argv[1]?.endsWith('run.ts')) {
  (async () => {
    try {
      process.loadEnvFile('.env.local'); // tsx does not load it, Next does
    } catch {}
    const i = process.argv.indexOf('--remote');
    let res: RunsResponse;
    if (i >= 0) {
      const baseUrl = process.argv[i + 1];
      if (!baseUrl) throw new Error('usage: pnpm agent [--remote <baseUrl>]');
      const r = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/agent/tick`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env('CRON_SECRET')}` },
      });
      res = (await r.json()) as RunsResponse;
    } else {
      res = await runTick();
    }
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.ok ? 0 : 1);
  })().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
