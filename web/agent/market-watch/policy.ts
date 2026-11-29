import { formatTusdc } from '../../lib/format';
import { attestFloor, rebateCost, type PointLike, type ReceiptLike } from '../../lib/rebate';
import type { Decision, Listing, Match, Proposal, WatchEntry } from '../types';

// Pure: no env, no network, no clock. Time arrives as chain.now.

export const MIN_ATTEST_CONFIDENCE = 0.85;
// Undecided which currencies count as tUSDC; demo peg treats these 1:1.
const TUSDC_CURRENCIES = ['USD', 'USDC', 'TUSDC'];

export interface ChainView {
  price: bigint; // product.price, base units
  policy: { maxDropBps: bigint; cooldownSecs: bigint; lastAttestTs: bigint; active: boolean } | null; // Market Watch AgentPolicy, null if missing or no key
  points: PointLike[]; // every PricePoint of the product
  receipts: ReceiptLike[]; // the product's receipts (any status)
  now: bigint; // unix seconds
  available?: bigint; // vault balance minus merchant.reserved, base units; unset = unknown (the exposure breaker fails closed)
}

/** Major units to base units (6 decimals), exact via the toFixed(6) string, never price * 1e6 (8.2 * 1e6 = 8199999.999…). */
export function toBaseUnits(price: number): bigint {
  return BigInt(price.toFixed(6).replace('.', ''));
}

/** Rebate cost of cutting the checkout price to `observed`, across the open receipts. */
export function exposureOf(observed: bigint, chain: ChainView) {
  return rebateCost(observed, chain.receipts.filter((r) => r.status === 'open'), chain.now);
}

/** The price cut the merchant signs on: new price = observed, with its rebate cost. */
export function proposalOf(listing: Listing, match: Match, observed: bigint, chain: ChainView): Proposal {
  const { cost, receiptsAffected } = exposureOf(observed, chain);
  const at = formatTusdc(observed);
  // Scraped text is untrusted: JSON-quote and cap it so it cannot forge the cost sentence the merchant signs on.
  const q = (s: string) => JSON.stringify(s.slice(0, 120));
  const rationale =
    `${q(listing.seller)} lists ${q(listing.title)} at ${at}; same item (confidence ${match.confidence.toFixed(2)}). ` +
    `Cutting to ${at} costs ${formatTusdc(cost)} tUSDC across ${receiptsAffected} open receipt${receiptsAffected === 1 ? '' : 's'}.`;
  return { new_price: Number(observed), exposure: Number(cost), receipts_affected: receiptsAffected, rationale };
}

export function decide(entry: WatchEntry, listing: Listing, match: Match | null, chain: ChainView): Decision {
  const skip = (...reasons: string[]): Decision => ({ action: 'skip', reasons, ...(match ? { match } : {}) });

  // 1
  if (!match) return skip('matcher returned no valid output');
  // 2
  if (!TUSDC_CURRENCIES.includes(listing.currency.trim().toUpperCase())) {
    return skip(`unsupported currency "${listing.currency}"`);
  }
  // 3 (D24): toFixed switches to exponent notation at 1e21, so bound it before converting.
  const observed = Number.isFinite(listing.price) && Math.abs(listing.price) < 1e21 ? toBaseUnits(listing.price) : null;
  if (observed === null || observed !== BigInt(match.observed_base_units)) {
    return skip(`observed_base_units mismatch: code ${observed ?? listing.price}, LLM ${match.observed_base_units}`);
  }
  // 4
  if (!match.same_item) return skip('not the same item', ...match.reasons);
  // 5
  if (observed <= BigInt(0) || observed >= chain.price) {
    return skip(`not below the checkout price: ${formatTusdc(observed)} vs ${formatTusdc(chain.price)}`);
  }

  const at = formatTusdc(observed);
  const done = (action: 'attest' | 'propose', passed: string[], extra: Partial<Decision> = {}): Decision => ({
    action,
    reasons: [...passed, ...match.reasons],
    observed_base_units: Number(observed),
    match,
    ...extra,
  });

  // A competitor never attests: branch on kind before any attest check.
  if (entry.kind === 'competitor') {
    return done('propose', [`competitor listing, same item, ${at} below checkout ${formatTusdc(chain.price)}`], {
      proposal: proposalOf(listing, match, observed, chain),
    });
  }

  // Fail closed: only an explicit own_channel may reach attest, even if the caller skipped WatchEntry.parse.
  if (entry.kind !== 'own_channel') return skip(`unknown kind ${JSON.stringify(entry.kind)}`);
  // 6
  if (match.confidence < MIN_ATTEST_CONFIDENCE) {
    return skip(`confidence below ${MIN_ATTEST_CONFIDENCE}: ${match.confidence}`);
  }
  // 7
  const policy = chain.policy;
  if (!policy || !policy.active) return skip('agent policy missing or revoked');
  // 8 (D16, inclusive)
  const floor = attestFloor(chain.price, policy.maxDropBps);
  if (observed < floor) return skip(`below on-chain floor: ${at} < ${formatTusdc(floor)}`);
  // 9
  const readyAt = policy.lastAttestTs + policy.cooldownSecs;
  if (chain.now < readyAt) return skip(`agent cooldown: ${readyAt - chain.now}s left`);
  // 10 (D17): any point after the last Store point with price <= observed already covers this drop.
  const lastStore = chain.points.reduce((m, p) => (p.source === 'store' && p.index > m ? p.index : m), BigInt(-1));
  const dup = chain.points.find((p) => p.index > lastStore && p.price <= observed);
  if (dup) return skip(`already recorded: point #${dup.index} at ${formatTusdc(dup.price)}`);

  return done('attest', [
    `own channel, same item, confidence ${match.confidence} >= ${MIN_ATTEST_CONFIDENCE}`,
    `${at} below checkout ${formatTusdc(chain.price)}, at or above floor ${formatTusdc(floor)}`,
    'cooldown elapsed, not already recorded',
  ]);
}
