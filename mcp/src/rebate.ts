// Port of the eligibility helpers in web/lib/rebate.ts, which mirror the program's math.rs.
// Every division is bigint floor division. Keep in step with the web copy.

export type ReceiptLike = {
  pricePaid: bigint
  maxRebate: bigint
  paid: bigint
  reserved: bigint
  firstPoint: bigint
  purchaseTs: bigint
  deadlineTs: bigint
  status: 'open' | 'settled' | 'expired'
}

export type PointLike = {
  index: bigint
  price: bigint
  ts: bigint
  source: 'store' | 'oracle'
}

/** floor(price × capBps / 10000). */
export function maxRebate(price: bigint, capBps: bigint | number): bigint {
  return (price * BigInt(capBps)) / 10_000n
}

/** min(pricePaid − pointPrice, maxRebate); 0 when the point is not a drop. */
export function owed(pricePaid: bigint, pointPrice: bigint, cap: bigint): bigint {
  if (pointPrice >= pricePaid) return 0n
  const gap = pricePaid - pointPrice
  return gap < cap ? gap : cap
}

/** max(0, owed − paid). Math only: no status or window checks. */
export function claimable(receipt: ReceiptLike, point: PointLike): bigint {
  const left = owed(receipt.pricePaid, point.price, receipt.maxRebate) - receipt.paid
  return left > 0n ? left : 0n
}

/** The program's checks, in its order (D4). */
export function eligible(receipt: ReceiptLike, point: PointLike, now: bigint, graceSecs: bigint): boolean {
  return (
    receipt.status === 'open' &&
    point.index >= receipt.firstPoint &&
    point.ts < receipt.deadlineTs &&
    now < receipt.deadlineTs + graceSecs &&
    point.price < receipt.pricePaid &&
    claimable(receipt, point) > 0n
  )
}

/** Cheapest eligible point (ties: lowest index) and what it pays now; amount 0n when nothing is claimable. */
export function claimableNow(
  receipt: ReceiptLike,
  points: PointLike[],
  now: bigint,
  graceSecs: bigint,
): { best: PointLike | null; amount: bigint } {
  let best: PointLike | null = null
  for (const p of points) {
    if (!eligible(receipt, p, now, graceSecs)) continue
    if (!best || p.price < best.price || (p.price === best.price && p.index < best.index)) best = p
  }
  return { best, amount: best ? claimable(receipt, best) : 0n }
}
