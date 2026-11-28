// Presentation-only maths for the buyer charts. Relative imports so vitest (no `@/` alias) can load it.
import { formatCountdown } from "../../../lib/format";
import type { PointLike, ReceiptLike } from "../../../lib/rebate";

/** 24 h clock with seconds, e.g. "16:52:10". */
export const clock = (unixSecs: number) =>
  new Date(unixSecs * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** "30 s", "10 min", "1 min 30 s", "2 h", "1 h 5 min". */
export function span(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  if (s < 60) return `${s} s`;
  if (s < 3600) return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`;
  const m = Math.round((s % 3600) / 60);
  return m ? `${Math.floor(s / 3600)} h ${m} min` : `${s / 3600} h`;
}

/**
 * Share of the timeline track given to the protection window (the rest is the claim period).
 * shortcut: clamped to 0.6..0.8 so a 30 s grace next to a 10 min window still has room for its label; both
 * durations are printed on the track, so the schematic never implies a scale. Make it proportional if the two converge.
 */
export function windowShare(windowSecs: number, graceSecs: number | null): number {
  if (graceSecs === null || windowSecs + graceSecs <= 0) return 0.75;
  return Math.min(0.8, Math.max(0.6, windowSecs / (windowSecs + graceSecs)));
}

/**
 * Cheapest price drop that counts for this receipt: at or after its first point, inside its window, below what was
 * paid (the same three tests as eligibility(): PointBeforePurchase, DropOutsideWindow, NoPriceDrop). null = none yet.
 */
export function lowestInWindow(r: ReceiptLike, points: PointLike[]): PointLike | null {
  let low: PointLike | null = null;
  for (const p of points) {
    if (p.index < r.firstPoint || p.ts >= r.deadlineTs || p.price >= r.pricePaid) continue;
    if (!low || p.price < low.price) low = p;
  }
  return low;
}

export type RingPhase = {
  /** Seconds left in the current phase, and the phase's full length (both > 0 except when closed). */
  left: number;
  total: number;
  /** Centre number, e.g. "4:12". */
  value: string;
  /** Centre caption, e.g. "left in window". */
  caption: string;
  /** Which arc colour: the protection window, the claim period after it, or nothing left. */
  kind: "window" | "claim" | "closed";
};

/** The claim-window ring: time left in the protection window, then in the claim period, then closed. */
export function ringPhase(r: ReceiptLike, now: bigint, grace: bigint): RingPhase {
  const closed = (caption: string): RingPhase => ({ left: 0, total: 1, value: "0:00", caption, kind: "closed" });
  if (r.status === "settled") return closed("settled");
  if (r.status === "expired") return closed("expired");
  if (now < r.deadlineTs) {
    const left = Number(r.deadlineTs - now);
    return { left, total: Number(r.deadlineTs - r.purchaseTs), value: formatCountdown(left), caption: "left in window", kind: "window" };
  }
  const end = r.deadlineTs + grace;
  if (now < end) {
    const left = Number(end - now);
    return { left, total: Number(grace), value: formatCountdown(left), caption: "left to claim", kind: "claim" };
  }
  return closed("claim period over");
}
