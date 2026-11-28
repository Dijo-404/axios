// Mirrors the program's math.rs: every division is bigint floor division.
// shortcut: BigInt(...) not `0n` because web/tsconfig.json targets ES2017 (TS2737); use literals once target >= ES2020.

export type ReceiptLike = {
  pricePaid: bigint;
  maxRebate: bigint;
  paid: bigint;
  reserved: bigint;
  firstPoint: bigint;
  purchaseTs: bigint;
  deadlineTs: bigint;
  status: "open" | "settled" | "expired";
  claimDelegate: string | null;
};

export type PointLike = {
  index: bigint;
  price: bigint;
  ts: bigint;
  source: "store" | "oracle";
};

export type EligibilityError =
  | "NotOpen"
  | "PointBeforePurchase"
  | "DropOutsideWindow"
  | "ClaimWindowClosed"
  | "NoPriceDrop"
  | "NothingToClaim";

export type Eligibility = { ok: true } | { ok: false; error: EligibilityError };

const BPS = BigInt(10_000);
const ZERO = BigInt(0);

/** floor(price × capBps / 10000). `capBps` may be a number because Anchor decodes u16 as number. */
export function maxRebate(price: bigint, capBps: bigint | number): bigint {
  return (price * BigInt(capBps)) / BPS;
}

/** min(pricePaid − pointPrice, maxRebate); 0 when the point is not a drop. */
export function owed(pricePaid: bigint, pointPrice: bigint, maxRebate: bigint): bigint {
  if (pointPrice >= pricePaid) return ZERO;
  const gap = pricePaid - pointPrice;
  return gap < maxRebate ? gap : maxRebate;
}

/** max(0, owed − paid). Math only: no status or window checks. */
export function claimable(receipt: ReceiptLike, point: PointLike): bigint {
  const left = owed(receipt.pricePaid, point.price, receipt.maxRebate) - receipt.paid;
  return left > ZERO ? left : ZERO;
}

/** First failing check, in the program's order (D4). */
export function eligibility(receipt: ReceiptLike, point: PointLike, now: bigint, graceSecs: bigint): Eligibility {
  if (receipt.status !== "open") return { ok: false, error: "NotOpen" };
  if (point.index < receipt.firstPoint) return { ok: false, error: "PointBeforePurchase" };
  if (point.ts >= receipt.deadlineTs) return { ok: false, error: "DropOutsideWindow" };
  if (now >= receipt.deadlineTs + graceSecs) return { ok: false, error: "ClaimWindowClosed" };
  if (point.price >= receipt.pricePaid) return { ok: false, error: "NoPriceDrop" };
  if (claimable(receipt, point) === ZERO) return { ok: false, error: "NothingToClaim" };
  return { ok: true };
}

/** Cheapest eligible point (ties: lowest index), or null. Input need not be sorted. */
export function bestPoint(
  receipt: ReceiptLike,
  points: PointLike[],
  now: bigint,
  graceSecs: bigint,
): PointLike | null {
  let best: PointLike | null = null;
  for (const p of points) {
    if (!eligibility(receipt, p, now, graceSecs).ok) continue;
    if (!best || p.price < best.price || (p.price === best.price && p.index < best.index)) best = p;
  }
  return best;
}

/** Total exposure if the price were cut to `candidatePrice`, over open receipts still inside their window. */
export function rebateCost(
  candidatePrice: bigint,
  openReceipts: ReceiptLike[],
  now: bigint,
): { cost: bigint; receiptsAffected: number } {
  let cost = ZERO;
  let receiptsAffected = 0;
  for (const r of openReceipts) {
    if (r.status !== "open" || now >= r.deadlineTs) continue;
    const term = owed(r.pricePaid, candidatePrice, r.maxRebate) - r.paid;
    if (term > ZERO) {
      cost += term;
      receiptsAffected++;
    }
  }
  return { cost, receiptsAffected };
}

/** floor(price × (10000 − maxDropBps) / 10000) (D16). */
export function attestFloor(price: bigint, maxDropBps: bigint | number): bigint {
  return (price * (BPS - BigInt(maxDropBps))) / BPS;
}
