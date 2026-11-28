/**
 * Receipts to alert about: claimable amount is non-zero and differs from the last poll (a new drop, or claimable
 * again after a claim). `prev` null is the first poll after connecting: it only sets the baseline, so opening the
 * app never replays old alerts.
 */
export function newlyClaimable(prev: Map<string, bigint> | null, next: Map<string, bigint>): [string, bigint][] {
  if (!prev) return []
  return [...next].filter(([key, amount]) => amount > 0n && prev.get(key) !== amount)
}
