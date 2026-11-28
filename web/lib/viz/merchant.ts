// Pure data derivations for the merchant dashboard charts. Read-only: they reshape what the page already loads.
// Bigint base units in; plain numbers only where a chart plots them. Relative imports so vitest resolves them.
import { bestPoint, type PointLike, type ReceiptLike } from "../rebate";

// shortcut: BigInt(...) not literals because web/tsconfig.json targets ES2017 (TS2737).
const ZERO = BigInt(0);
const BPS = BigInt(10_000);

/** Base units to tUSDC as a float, for plotting only (labels still go through formatTusdc). */
export const toTusdc = (base: bigint): number => Number(base) / 1e6;

export type VaultSplit = { total: bigint; reserved: bigint; available: bigint };

/** Vault = Reserved + Available, with Available floored at 0 so the donut never gets a negative slice. */
export function vaultSplit(vault: bigint | null, reserved: bigint | null): VaultSplit | null {
  if (vault === null || reserved === null) return null;
  const available = vault > reserved ? vault - reserved : ZERO;
  return { total: vault, reserved, available };
}

export type PriceStep = { t: number; price: number; source: PointLike["source"] | "now"; index: number | null };

/**
 * Price points as a step series (ts ascending), plus a trailing "now" step at the live price so the last
 * segment reaches the present. `now` is unix seconds; 0 (prerender) adds no trailing step.
 */
export function priceSeries(points: PointLike[], now: number, current: bigint | null): PriceStep[] {
  const out: PriceStep[] = [...points]
    .sort((a, b) => (a.ts === b.ts ? Number(a.index - b.index) : Number(a.ts - b.ts)))
    .map((p) => ({ t: Number(p.ts), price: toTusdc(p.price), source: p.source, index: Number(p.index) }));
  const last = out[out.length - 1];
  if (last && current !== null && now > last.t) out.push({ t: now, price: toTusdc(current), source: "now", index: null });
  return out;
}

export type ReleaseBucket = { key: string; label: string; reserved: bigint; receipts: number };

// Upper edges in seconds until a receipt becomes expirable. Bucket 0 is "already expirable".
const EDGES: [number, string][] = [
  [0, "Now"],
  [60, "< 1 min"],
  [300, "1-5 min"],
  [900, "5-15 min"],
  [3600, "15-60 min"],
  [21_600, "1-6 h"],
  [86_400, "6-24 h"],
  [604_800, "1-7 d"],
  [Infinity, "> 7 d"],
];

/**
 * Reserved tUSDC of open receipts, bucketed by time until expire() may release it (deadline + grace).
 * Returns buckets from "Now" up to the furthest non-empty one, or [] when nothing is reserved.
 */
export function releaseBuckets(receipts: ReceiptLike[], graceSecs: bigint, now: number): ReleaseBucket[] {
  const buckets = EDGES.map(([, label], i) => ({ key: `b${i}`, label, reserved: ZERO, receipts: 0 }));
  let furthest = -1;
  for (const r of receipts) {
    if (r.status !== "open" || r.reserved <= ZERO) continue;
    const left = Number(r.deadlineTs + graceSecs) - now;
    const i = EDGES.findIndex(([edge]) => left <= edge);
    buckets[i].reserved += r.reserved;
    buckets[i].receipts++;
    furthest = Math.max(furthest, i);
  }
  return furthest < 0 ? [] : buckets.slice(0, furthest + 1);
}

export type StatusKey = "open" | "claimable" | "settled" | "expired" | "closed";
export type StatusCount = { status: StatusKey; label: string; count: number };

const STATUS_LABEL: Record<StatusKey, string> = {
  open: "Open",
  claimable: "Claimable",
  settled: "Settled",
  expired: "Expired",
  closed: "Closed",
};

/**
 * Receipts per status. Claimable = open with an eligible point (lib/rebate bestPoint); Open counts the rest.
 * `closed` comes from ReceiptClosed events, because a closed receipt no longer exists on-chain.
 */
export function statusCounts(
  receipts: ReceiptLike[],
  points: PointLike[],
  now: number,
  graceSecs: bigint,
  closed: number,
): StatusCount[] {
  const n: Record<StatusKey, number> = { open: 0, claimable: 0, settled: 0, expired: 0, closed };
  const t = BigInt(now);
  for (const r of receipts) {
    if (r.status === "open") n[bestPoint(r, points, t, graceSecs) ? "claimable" : "open"]++;
    else n[r.status]++;
  }
  return (Object.keys(STATUS_LABEL) as StatusKey[]).map((s) => ({ status: s, label: STATUS_LABEL[s], count: n[s] }));
}

/**
 * Revenue: price paid on every receipt still on-chain, plus recent ReceiptIssued events whose receipt is gone
 * (closed). Keyed by receipt address so a buy is never counted twice.
 */
export function revenue(
  receipts: { key: string; pricePaid: bigint }[],
  issued: { receipt: string; pricePaid: bigint }[],
): bigint {
  const seen = new Map<string, bigint>();
  for (const r of receipts) seen.set(r.key, r.pricePaid);
  for (const e of issued) if (!seen.has(e.receipt)) seen.set(e.receipt, e.pricePaid);
  let sum = ZERO;
  for (const v of seen.values()) sum += v;
  return sum;
}

/**
 * Rebates paid on the same receipts revenue() counts, so the share never mixes all-time and recent figures:
 * `paid` on every receipt still on-chain, plus, for closed receipts with a recent ReceiptIssued event, the highest
 * cumulative `paid` among their RebateClaimed events.
 */
export function rebatesPaid(
  receipts: { key: string; paid: bigint }[],
  issued: { receipt: string }[],
  claimed: { receipt: string; paid: bigint }[],
): bigint {
  const onChain = new Set(receipts.map((r) => r.key));
  const last = new Map<string, bigint>();
  for (const c of claimed) if (c.paid > (last.get(c.receipt) ?? ZERO)) last.set(c.receipt, c.paid);
  let sum = ZERO;
  for (const r of receipts) sum += r.paid;
  for (const k of new Set(issued.map((e) => e.receipt))) if (!onChain.has(k)) sum += last.get(k) ?? ZERO;
  return sum;
}

/** Rebates as a percent of revenue, to 2 decimals (floored, like every amount here). null without revenue. */
export function discountPct(rebates: bigint, revenueBase: bigint): number | null {
  if (revenueBase <= ZERO) return null;
  return Number((rebates * BPS) / revenueBase) / 100;
}
