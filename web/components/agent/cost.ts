// Pure rebate-cost helpers for the agent panel (spec § Rebate cost of a price cut). Bigint base units throughout.
// BigInt(...) not `0n`: web/tsconfig.json targets ES2017, which rejects bigint literals (TS2737).
import { formatTusdc } from "../../lib/format";
import { bestPoint, claimable, rebateCost, type PointLike, type ReceiptLike } from "../../lib/rebate";

const ZERO = BigInt(0);
const TWO = BigInt(2);

export type CostPoint = { price: bigint; cost: bigint; receipts: number };

/** Total exposure cost(p) for every candidate from price / 2 up to price, in `step` increments, price included. */
export function costCurve(
  price: bigint,
  receipts: ReceiptLike[],
  now: bigint,
  step: bigint = BigInt(500_000),
): CostPoint[] {
  if (step <= ZERO) throw new Error("costCurve: step must be > 0");
  const at = (p: bigint): CostPoint => {
    const { cost, receiptsAffected } = rebateCost(p, receipts, now);
    return { price: p, cost, receipts: receiptsAffected };
  };
  const out: CostPoint[] = [];
  for (let p = price / TWO; p < price; p += step) out.push(at(p));
  out.push(at(price));
  return out;
}

/**
 * What a cut to `p` adds on top of what open, in-window receipts can already claim from their best point.
 * Floored at 0 per receipt: a receipt whose best point is already below p owes nothing extra.
 */
export function marginalCost(
  p: bigint,
  receipts: ReceiptLike[],
  points: PointLike[],
  now: bigint,
  graceSecs: bigint,
): bigint {
  const candidate: PointLike = { index: ZERO, price: p, ts: ZERO, source: "store" };
  let total = ZERO;
  for (const r of receipts) {
    // Same receipt set as rebateCost: Open and now < deadline.
    if (r.status !== "open" || now >= r.deadlineTs) continue;
    const best = bestPoint(r, points, now, graceSecs);
    const extra = claimable(r, candidate) - (best ? claimable(r, best) : ZERO);
    if (extra > ZERO) total += extra;
  }
  return total;
}

/**
 * The proposal card's headline. Once the checkout price is the proposed price the cut is applied: there is no cut
 * left to cost, so no cost sentence. Otherwise rebateCost over the receipts, which counts Open, in-window ones only.
 */
export function proposalHeadline(p: bigint, price: bigint | null, receipts: ReceiptLike[], now: bigint | null): string {
  if (price === p) return `Applied: price is ${formatTusdc(p)}`;
  if (now === null) return `Cutting to ${formatTusdc(p)}: loading receipts…`;
  const { cost, receiptsAffected: n } = rebateCost(p, receipts, now);
  return `Cutting to ${formatTusdc(p)} costs ${formatTusdc(cost)} tUSDC across ${n} open receipt${n === 1 ? "" : "s"}`;
}

/** The logged rationale minus its closing cost sentence (agent/market-watch/policy.ts): the card states the cost live. */
export function listingRationale(rationale: string): string {
  // Anchored at the end: scraped text sits earlier, JSON-quoted, so a forged cost sentence there is kept.
  return rationale.replace(/\s*Cutting to \S+ costs \S+ tUSDC across \d+ open receipts?\.$/, "");
}
