// Relative import so vitest (no `@/` alias) can load it.
import { eligibility, type EligibilityError, type PointLike, type ReceiptLike } from "../../lib/rebate";

const REASON: Record<EligibilityError, string> = {
  NotOpen: "This receipt is no longer open",
  PointBeforePurchase: "The price dropped before your purchase",
  DropOutsideWindow: "The price dropped after the guarantee window closed",
  ClaimWindowClosed: "The claim period has ended",
  NoPriceDrop: "No price drop since purchase",
  NothingToClaim: "You already claimed this drop",
};

/** Why Claim is disabled: eligibility() on the cheapest point since purchase (D4 order). */
export function claimDisabledReason(data: ReceiptLike, points: PointLike[], now: bigint, grace: bigint): string {
  let cheapest: PointLike | null = null;
  for (const p of points) {
    const cheaper = !cheapest || p.price < cheapest.price || (p.price === cheapest.price && p.index < cheapest.index);
    if (p.index >= data.firstPoint && cheaper) cheapest = p;
  }
  if (!cheapest) return "No price drop since purchase";
  const e = eligibility(data, cheapest, now, grace);
  return e.ok ? "Nothing to claim" : `${REASON[e.error]} (${e.error})`;
}
