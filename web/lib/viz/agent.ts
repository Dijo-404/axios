// Pure data derivations for the Market Watch charts. Read-only. Relative imports so vitest resolves them.
import type { Action, AgentRun } from "../../agent/types";
import type { PointLike } from "../rebate";

// A tick visits each watchlist URL once and finishes inside the route's 60 s maxDuration.
const BATCH_GAP_SECS = 120;

const ts = (r: AgentRun): number | null => {
  const t = r.created_at ? Date.parse(r.created_at) : NaN;
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
};

/**
 * Splits runs (newest first, as the page holds them) into ticks, newest first. A tick ends where a URL repeats
 * or where two logged runs are more than 120 s apart. Fresh runs without created_at group by the URL rule alone.
 */
export function batches(runs: AgentRun[]): AgentRun[][] {
  const out: AgentRun[][] = [];
  let cur: AgentRun[] = [];
  let urls = new Set<string>();
  let prev: number | null = null;
  for (const r of runs) {
    const t = ts(r);
    const gap = t !== null && prev !== null && Math.abs(prev - t) > BATCH_GAP_SECS;
    if (cur.length && (urls.has(r.url) || gap)) {
      out.push(cur);
      cur = [];
      urls = new Set();
    }
    cur.push(r);
    urls.add(r.url);
    if (t !== null) prev = t;
  }
  if (cur.length) out.push(cur);
  return out;
}

export type DecisionCount = { action: Action; label: string; count: number };

/** attest / propose / skip counts, always in that order (colour follows the action, not the rank). */
export function decisionCounts(batch: AgentRun[]): DecisionCount[] {
  const labels: Record<Action, string> = { attest: "Attest", propose: "Propose", skip: "Skip" };
  return (Object.keys(labels) as Action[]).map((a) => ({
    action: a,
    label: labels[a],
    count: batch.filter((r) => r.action === a).length,
  }));
}

/** "Own store", "Rival", "Rival (body only)": from kind and the ?listing= query, never the raw URL. */
export function listingLabel(run: Pick<AgentRun, "url" | "kind">): string {
  let listing: string | null = null;
  try {
    listing = new URL(run.url, "http://x").searchParams.get("listing");
  } catch {
    // Keep the bare kind label.
  }
  const base = run.kind === "own_channel" ? "Own store" : "Rival";
  return listing ? `${base} (${listing.replace(/[-_]+/g, " ")})` : base;
}

export type ConfidenceRow = { key: string; label: string; confidence: number; sameItem: boolean };

/** One row per listing the model judged, in watchlist order (runs arrive newest first). */
export function confidenceRows(batch: AgentRun[]): ConfidenceRow[] {
  return [...batch].reverse().flatMap((r, i) => {
    const m = r.decision.match;
    return m ? [{ key: `${i}:${r.url}`, label: listingLabel(r), confidence: m.confidence, sameItem: m.same_item }] : [];
  });
}

export type RivalPoint = { t: number; rival: number | null; checkout: number | null };

/** Price in effect at unix second `t`: the newest point with ts <= t, in tUSDC. */
function priceAt(points: PointLike[], t: number): number | null {
  let best: PointLike | null = null;
  for (const p of points) if (Number(p.ts) <= t && (!best || p.index > best.index)) best = p;
  return best ? Number(best.price) / 1e6 : null;
}

/**
 * One point per logged tick, oldest first: the cheapest competitor the model called the same item, and the
 * checkout price on-chain at that moment. Ticks without created_at (this session's fresh runs) are skipped.
 */
export function rivalSeries(runs: AgentRun[], points: PointLike[]): RivalPoint[] {
  const out: RivalPoint[] = [];
  for (const b of batches(runs)) {
    const times = b.map(ts).filter((t): t is number => t !== null);
    if (!times.length) continue;
    const t = Math.max(...times);
    const rivals = b
      .filter((r) => r.kind === "competitor" && r.decision.match?.same_item)
      .map((r) => r.decision.observed_base_units ?? (r.extracted ? Math.round(r.extracted.price * 1e6) : null))
      .filter((v): v is number => v !== null);
    out.push({ t, rival: rivals.length ? Math.min(...rivals) / 1e6 : null, checkout: priceAt(points, t) });
  }
  return out.reverse();
}

export type Cooldown = { remaining: number; elapsed: number; ready: boolean };

/**
 * Seconds until attest_price passes its cooldown check (now >= last_attest_ts + cooldown_secs), and the elapsed
 * share of the cooldown in [0, 1]. A never-used policy (last_attest_ts 0) or a 0 s cooldown is ready.
 */
export function cooldownRemaining(lastAttestTs: number, cooldownSecs: number, now: number): Cooldown {
  const remaining = Math.max(0, lastAttestTs + cooldownSecs - now);
  const elapsed = cooldownSecs > 0 ? 1 - remaining / cooldownSecs : 1;
  return { remaining, elapsed: Math.min(1, Math.max(0, elapsed)), ready: remaining === 0 };
}
