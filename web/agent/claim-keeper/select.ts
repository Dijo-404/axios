// Pure selection logic for Claim Keeper: which receipts to claim, with which point, and when the final sweep runs.
import { bestPoint, claimable, type PointLike, type ReceiptLike } from "../../lib/rebate";

// BigInt(...) not literals: web/tsconfig.json targets ES2017 (TS2737).
const ZERO = BigInt(0);
const FINAL_SWEEP_LEAD = BigInt(120);

/** `buyer` is not in ReceiptLike, so it rides along here for the ClaimPlan log line. */
export interface DelegatedReceipt {
  pubkey: string;
  product: string;
  buyer: string;
  receipt: ReceiptLike;
}

export interface ClaimPlan {
  receipt: string;
  product: string;
  buyer: string;
  pointIndex: bigint;
  amount: bigint;
}

/** One plan per Open receipt delegated to `keeper` with something claimable, using the cheapest eligible point. */
export function selectClaims(a: {
  receipts: DelegatedReceipt[];
  pointsByProduct: Map<string, PointLike[]>;
  keeper: string;
  now: bigint;
  graceSecs: bigint;
}): ClaimPlan[] {
  const plans: ClaimPlan[] = [];
  for (const d of a.receipts) {
    const r = d.receipt;
    if (r.status !== "open" || r.claimDelegate !== a.keeper) continue;
    const best = bestPoint(r, a.pointsByProduct.get(d.product) ?? [], a.now, a.graceSecs);
    const amount = best ? claimable(r, best) : ZERO;
    if (best && amount > ZERO) {
      plans.push({ receipt: d.pubkey, product: d.product, buyer: d.buyer, pointIndex: best.index, amount });
    }
  }
  return plans;
}

/** Unix seconds of the last-chance sweep: 2 minutes before the claim period closes. */
export function finalSweepAt(r: ReceiptLike, graceSecs: bigint): bigint {
  return r.deadlineTs + graceSecs - FINAL_SWEEP_LEAD;
}
