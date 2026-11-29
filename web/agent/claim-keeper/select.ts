// Pure selection logic for Claim Keeper: which receipts to claim, with which point, and when the final sweep runs.
import { bestPoint, claimable, eligibility, type PointLike, type ReceiptLike } from "../../lib/rebate";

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

export interface SkippedReceipt {
  receipt: string;
  buyer: string;
  reason: string;
}

interface SelectArgs {
  receipts: DelegatedReceipt[];
  pointsByProduct: Map<string, PointLike[]>;
  keeper: string;
  now: bigint;
  graceSecs: bigint;
}

/** One plan per Open receipt delegated to `keeper` with something claimable, using the cheapest eligible point. */
export function selectClaims(a: SelectArgs): ClaimPlan[] {
  return explainClaims(a).plans;
}

/** selectClaims plus, for every receipt without a plan, why (the `--once` summary prints these). */
export function explainClaims(a: SelectArgs): { plans: ClaimPlan[]; skipped: SkippedReceipt[] } {
  const plans: ClaimPlan[] = [];
  const skipped: SkippedReceipt[] = [];
  for (const d of a.receipts) {
    const r = d.receipt;
    const skip = (reason: string) => skipped.push({ receipt: d.pubkey, buyer: d.buyer, reason });
    if (r.status !== "open") {
      skip(`receipt is ${r.status}`);
      continue;
    }
    if (r.claimDelegate !== a.keeper) {
      skip("not delegated to this keeper");
      continue;
    }
    const points = a.pointsByProduct.get(d.product) ?? [];
    const best = bestPoint(r, points, a.now, a.graceSecs);
    const amount = best ? claimable(r, best) : ZERO;
    if (best && amount > ZERO) {
      plans.push({ receipt: d.pubkey, product: d.product, buyer: d.buyer, pointIndex: best.index, amount });
    } else if (points.length === 0) {
      skip("no price points");
    } else {
      const errors = new Set(points.map((p) => eligibility(r, p, a.now, a.graceSecs)).map((e) => (e.ok ? "NothingToClaim" : e.error)));
      skip(`no eligible price point (${[...errors].join(", ")})`);
    }
  }
  return { plans, skipped };
}

/** Unix seconds of the last-chance sweep: 2 minutes before the claim period closes. */
export function finalSweepAt(r: ReceiptLike, graceSecs: bigint): bigint {
  return r.deadlineTs + graceSecs - FINAL_SWEEP_LEAD;
}
