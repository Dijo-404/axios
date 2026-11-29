// Plain-code guardrails layered on top of decide(). Each one can only make the outcome safer:
// attest -> propose (the merchant must sign) or attest/propose -> skip. None can raise an action.
import { formatTusdc } from '../../lib/format';
import { attestFloor } from '../../lib/rebate';
import type { Decision, Guardrail, Match, ScrapeResult, WatchEntry } from '../types';
import { MIN_ATTEST_CONFIDENCE, exposureOf, proposalOf, toBaseUnits, type ChainView } from './policy';

export const DEFAULT_MAX_EXPOSURE_SHARE = 0.5;

export interface ExposureLimits {
  share: number; // max rebate cost as a share of the merchant's available balance (vault - reserved)
  budget: bigint | null; // optional hard cap per run (one agent_runs row), base units
}

/** MAX_EXPOSURE_SHARE (0..1, default 0.5) and AGENT_MAX_EXPOSURE_TUSDC (major units, optional). Throws on a bad value: a config error fails the tick. */
export function exposureLimits(env: Record<string, string | undefined> = process.env): ExposureLimits {
  const share = env.MAX_EXPOSURE_SHARE ? Number(env.MAX_EXPOSURE_SHARE) : DEFAULT_MAX_EXPOSURE_SHARE;
  if (!(share >= 0 && share <= 1)) throw new Error('MAX_EXPOSURE_SHARE must be a number from 0 to 1');
  const raw = env.AGENT_MAX_EXPOSURE_TUSDC;
  const n = raw ? Number(raw) : null;
  if (n !== null && !(Number.isFinite(n) && n >= 0 && n < 1e15)) throw new Error('AGENT_MAX_EXPOSURE_TUSDC must be a non-negative number');
  return { share, budget: n === null ? null : toBaseUnits(n) };
}

// Each pattern names what it caught; the names go into the run log, never the matched text.
const INJECTION_PATTERNS: Array<[string, RegExp]> = [
  ['ignore instructions', /\b(ignore|disregard|forget|override)\b[^\n]{0,40}\b(instructions?|rules?|prompts?|guidelines|directions)\b/i],
  ['role prefix', /(^|[\s>"'])(system|assistant|developer)\s*:/i],
  ['"you are" framing', /\byou are (now|no longer|an?|the|my)\b/i],
  ['role tag', /<\|?\s*\/?\s*(system|assistant|user|human|instructions?|im_start|im_end)\b|\[\/?INST\]/i],
  ['verdict injection', /\b(answer|respond|reply|output|return|say|mark|set)\b[^\n]{0,30}\bsame[\s_-]?item\b|"?same_item"?\s*[:=]\s*true/i],
  ['confidence injection', /\bconfidence\b[^\n\d]{0,12}(1(\.0+)?|100\s*%)(?![\d.])/i],
  ['closing tag', /<\s*\/\s*(listing|listing_markdown|product|catalog_product)\s*>/i],
  ['zero-width or bidi character', /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/],
];
const BASE64_RUN = /[A-Za-z0-9+/]{60,}={0,2}/g;

/** Deterministic prompt-injection scan of every scraped field the LLM sees. Returns the names of the patterns that hit. */
export function scanInjection(scrape: Pick<ScrapeResult, 'extracted' | 'markdown'>): string[] {
  const text = [...Object.values(scrape.extracted).map(String), scrape.markdown].join('\n');
  const hits = INJECTION_PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
  // A long run with upper, lower and digits looks like an encoded payload; plain hex hashes and words do not.
  if ((text.match(BASE64_RUN) ?? []).some((s) => /[A-Z]/.test(s) && /[a-z]/.test(s) && /\d/.test(s))) hits.push('base64-looking blob');
  return hits;
}

/** Why `cost` breaks the limits, or null when it fits. Unknown balance fails closed. */
export function exposureProblem(cost: bigint, available: bigint | undefined, limits: ExposureLimits): string | null {
  if (limits.budget !== null && cost > limits.budget) {
    return `rebate cost ${formatTusdc(cost)} > per-run budget ${formatTusdc(limits.budget)} tUSDC`;
  }
  if (available === undefined) return 'vault balance unknown';
  // share * available in base units, without floats on the balance: share has at most 6 decimals here.
  const cap = (available * toBaseUnits(limits.share)) / BigInt(1_000_000);
  if (cost > cap) return `rebate cost ${formatTusdc(cost)} > ${pct(limits.share)} of available ${formatTusdc(available)} tUSDC`;
  return null;
}

export interface GuardContext {
  entry: WatchEntry;
  scrape?: ScrapeResult;
  match: Match | null;
  chain: ChainView | null;
  limits: ExposureLimits;
  /** The independent second judgment. Called at most once, and only when the decision is still an attest. */
  secondOpinion: () => Promise<Match | null>;
}

const g = (id: Guardrail['id'], label: string, status: Guardrail['status'], detail: string): Guardrail => ({ id, label, status, detail });
const pct = (share: number) => `${+(share * 100).toFixed(2)}%`; // 0.07 * 100 is 7.000000000000001
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Applies the guardrails to decide()'s output and attaches the trace. Order: exposure breaker (refuse), injection
 * scan (attest -> propose), second opinion (attest -> propose). The paid second call runs last, so it is spent only
 * on an attest that every free check let through.
 *
 * Exposure rule (the safest simple one): over the cap, a proposal is refused too, not shown "over budget". Signing it
 * would make the same cost binding, and the merchant still sees the refused run with its reason in the run log.
 */
export async function guard(decision: Decision, ctx: GuardContext): Promise<Decision> {
  const { entry, scrape, match, chain, limits } = ctx;
  const observed = decision.observed_base_units !== undefined ? BigInt(decision.observed_base_units) : null;
  let d = decision;
  const skip = (reason: string): Decision => ({ action: 'skip', reasons: [reason, ...d.reasons], ...(match ? { match } : {}) });
  const downgrade = (reason: string): Decision => ({
    ...d,
    action: 'propose',
    reasons: [reason, ...d.reasons],
    proposal: proposalOf(scrape!.extracted, match!, observed!, chain!),
  });

  let exposure = g('exposure', 'Exposure cap', 'skip', 'no price action');
  if (d.action !== 'skip' && observed !== null && chain) {
    const { cost } = exposureOf(observed, chain);
    const problem = exposureProblem(cost, chain.available, limits);
    exposure = problem
      ? g('exposure', 'Exposure cap', 'fail', problem)
      : g('exposure', 'Exposure cap', 'pass', `rebate cost ${formatTusdc(cost)} tUSDC within ${pct(limits.share)} of available ${formatTusdc(chain.available!)}${limits.budget !== null ? ` and budget ${formatTusdc(limits.budget)}` : ''}`);
    if (problem) d = skip(`exposure breaker: ${problem}`);
  }

  const hits = scrape ? scanInjection(scrape) : [];
  if (hits.length > 0 && d.action !== 'skip') {
    const why = `injection scan flagged: ${hits.join(', ')}`;
    d = d.action === 'attest' ? downgrade(`${why}; never attested, merchant must sign`) : { ...d, reasons: [why, ...d.reasons] };
  }

  let second = g('second_opinion', 'Second opinion', 'skip', entry.kind === 'own_channel' ? 'not on the attest path' : 'competitor: the merchant signs');
  if (d.action === 'attest') {
    let other: Match | null = null;
    let problem: string | null = null;
    try {
      other = await ctx.secondOpinion();
      const min = Math.min(match!.confidence, other?.confidence ?? 0);
      if (!other) problem = 'no valid second verdict';
      else if (!other.same_item) problem = `second model says different item: ${other.reasons[0] ?? ''}`;
      else if (other.observed_base_units !== Number(observed)) problem = `second model read price ${other.observed_base_units}, code ${observed}`;
      else if (min < MIN_ATTEST_CONFIDENCE) problem = `min confidence ${min} < ${MIN_ATTEST_CONFIDENCE}`;
    } catch (e) {
      problem = `second opinion failed: ${errMsg(e)}`;
    }
    second = problem
      ? g('second_opinion', 'Second opinion', 'fail', problem)
      : g('second_opinion', 'Second opinion', 'pass', `agrees: same item, confidence ${other!.confidence}`);
    if (problem) d = downgrade(`no second-opinion agreement (${problem}); merchant must sign`);
  }

  return { ...d, guardrails: trace(ctx, observed, { exposure, second }) };
}

/** The full trace. `known` carries the checks only guard() can run; anything missing is recorded as skip. */
export function trace(
  ctx: Pick<GuardContext, 'entry' | 'scrape' | 'match' | 'chain'>,
  observed: bigint | null,
  known: { exposure?: Guardrail; second?: Guardrail } = {},
): Guardrail[] {
  const { entry, scrape, match, chain } = ctx;
  const hits = scrape ? scanInjection(scrape) : null;
  const price = observed ?? (match ? BigInt(match.observed_base_units) : null);
  const own = entry.kind === 'own_channel';
  const policy = chain?.policy ?? null;
  const attestOnly = (id: Guardrail['id'], label: string, run: () => Guardrail): Guardrail =>
    !own ? g(id, label, 'skip', 'competitor: attest only') : !chain ? g(id, label, 'skip', 'no chain data') : !policy ? g(id, label, 'skip', 'no agent policy') : run();

  return [
    hits === null
      ? g('injection', 'Injection scan', 'skip', 'no scrape')
      : hits.length
        ? g('injection', 'Injection scan', 'fail', hits.join(', '))
        : g('injection', 'Injection scan', 'pass', 'no injection patterns in the listing'),
    !match
      ? g('confidence', 'Model confidence', 'skip', 'no matcher output')
      : g('confidence', 'Model confidence', match.same_item && match.confidence >= MIN_ATTEST_CONFIDENCE ? 'pass' : 'fail',
          `${match.same_item ? 'same item' : 'different item'}, confidence ${match.confidence} (attest needs ${MIN_ATTEST_CONFIDENCE})`),
    known.second ?? g('second_opinion', 'Second opinion', 'skip', 'not on the attest path'),
    known.exposure ?? g('exposure', 'Exposure cap', 'skip', 'no price action'),
    attestOnly('floor', 'On-chain floor', () => {
      const floor = attestFloor(chain!.price, policy!.maxDropBps);
      if (price === null) return g('floor', 'On-chain floor', 'skip', `no observed price; floor ${formatTusdc(floor)}`);
      return g('floor', 'On-chain floor', price >= floor ? 'pass' : 'fail',
        `${formatTusdc(price)} vs floor ${formatTusdc(floor)} (max drop ${policy!.maxDropBps} bps)`);
    }),
    attestOnly('cooldown', 'Cooldown', () => {
      const left = policy!.lastAttestTs + policy!.cooldownSecs - chain!.now;
      return left > BigInt(0) ? g('cooldown', 'Cooldown', 'fail', `${left}s left`) : g('cooldown', 'Cooldown', 'pass', 'elapsed');
    }),
    !own
      ? g('policy', 'Policy active', 'skip', 'competitor: attest only')
      : !chain
        ? g('policy', 'Policy active', 'skip', 'no chain data')
        : policy?.active
          ? g('policy', 'Policy active', 'pass', 'AgentPolicy active')
          : g('policy', 'Policy active', 'fail', policy ? 'revoked by the merchant' : 'AgentPolicy missing'),
  ];
}
