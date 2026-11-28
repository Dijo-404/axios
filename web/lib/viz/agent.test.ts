import { describe, expect, it } from "vitest";
import type { AgentRun } from "../../agent/types";
import type { PointLike } from "../rebate";
import { batches, confidenceRows, cooldownRemaining, decisionCounts, listingLabel, rivalSeries } from "./agent";

const run = (url: string, over: Partial<AgentRun> = {}, at?: string): AgentRun => ({
  product: "P",
  url,
  kind: url.includes("rival") ? "competitor" : "own_channel",
  extracted: null,
  decision: { action: "skip", reasons: [] },
  action: "skip",
  evidence_hash: null,
  tx_sig: null,
  created_at: at,
  ...over,
});
const verdict = (same: boolean, confidence: number, observed?: number): Partial<AgentRun> => ({
  decision: {
    action: same ? "propose" : "skip",
    reasons: [],
    observed_base_units: observed,
    match: { same_item: same, confidence, reasons: ["r"], observed_base_units: observed ?? 0 },
  },
  action: same ? "propose" : "skip",
});
const STORE = "https://x/mock/store";
const RIVAL = "https://x/mock/rival";
const BODY = "https://x/mock/rival?listing=body-only";

describe("batches", () => {
  it("starts a new tick when a URL repeats", () => {
    const b = batches([run(BODY), run(RIVAL), run(STORE), run(BODY), run(RIVAL)]);
    expect(b.map((x) => x.length)).toEqual([3, 2]);
  });
  it("starts a new tick after a 120 s gap", () => {
    const b = batches([
      run(RIVAL, {}, "2026-11-28T10:05:00Z"),
      run(STORE, {}, "2026-11-28T10:00:30Z"),
      run(BODY, {}, "2026-11-28T10:00:00Z"),
    ]);
    expect(b.map((x) => x.length)).toEqual([1, 2]);
  });
});

describe("decisionCounts", () => {
  it("counts every action in fixed order", () => {
    const counts = decisionCounts([run(STORE, { action: "attest" }), run(RIVAL, { action: "propose" }), run(BODY)]);
    expect(counts.map((c) => [c.action, c.count])).toEqual([
      ["attest", 1],
      ["propose", 1],
      ["skip", 1],
    ]);
  });
});

describe("listingLabel and confidenceRows", () => {
  it("names listings from kind and ?listing=", () => {
    expect(listingLabel(run(STORE))).toBe("Own store");
    expect(listingLabel(run(BODY))).toBe("Rival (body only)");
  });
  it("lists judged listings in watchlist order, skipping runs without a verdict", () => {
    const rows = confidenceRows([run(BODY, verdict(false, 0.91)), run(RIVAL, verdict(true, 0.97)), run(STORE)]);
    expect(rows.map((r) => [r.label, r.confidence, r.sameItem])).toEqual([
      ["Rival", 0.97, true],
      ["Rival (body only)", 0.91, false],
    ]);
  });
});

describe("rivalSeries", () => {
  const points: PointLike[] = [
    { index: BigInt(0), price: BigInt(20_000_000), ts: BigInt(Date.parse("2026-11-28T09:00:00Z") / 1000), source: "store" },
    { index: BigInt(1), price: BigInt(16_000_000), ts: BigInt(Date.parse("2026-11-28T10:30:00Z") / 1000), source: "store" },
  ];
  it("pairs the cheapest same-item rival with the checkout price at that tick, oldest first", () => {
    const s = rivalSeries(
      [
        run(STORE, {}), // fresh (no created_at): joins the newest tick and adds no time
        run(RIVAL, verdict(true, 0.9, 15_000_000), "2026-11-28T11:00:10Z"),
        run(BODY, verdict(false, 0.9, 12_000_000), "2026-11-28T11:00:00Z"),
        run(RIVAL, verdict(true, 0.9, 17_000_000), "2026-11-28T10:00:00Z"),
      ],
      points,
    );
    expect(s.map((p) => [p.rival, p.checkout])).toEqual([
      [17, 20],
      [15, 16],
    ]);
  });
  it("leaves the rival empty when no competitor was the same item", () => {
    expect(rivalSeries([run(BODY, verdict(false, 0.8, 1), "2026-11-28T11:00:00Z")], points)[0].rival).toBeNull();
  });
});

describe("cooldownRemaining", () => {
  it("counts down to last_attest_ts + cooldown_secs", () => {
    expect(cooldownRemaining(1000, 60, 1015)).toEqual({ remaining: 45, elapsed: 0.25, ready: false });
    expect(cooldownRemaining(1000, 60, 1060)).toEqual({ remaining: 0, elapsed: 1, ready: true });
  });
  it("is ready for a never-used policy or a 0 s cooldown", () => {
    expect(cooldownRemaining(0, 60, 1_795_882_033).ready).toBe(true);
    expect(cooldownRemaining(1000, 0, 1000)).toEqual({ remaining: 0, elapsed: 1, ready: true });
  });
});
