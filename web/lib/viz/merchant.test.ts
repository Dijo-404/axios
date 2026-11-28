import { describe, expect, it } from "vitest";
import type { PointLike, ReceiptLike } from "../rebate";
import { discountPct, priceSeries, rebatesPaid, releaseBuckets, revenue, statusCounts, vaultSplit } from "./merchant";

const b = (n: number) => BigInt(Math.round(n * 1e6));
const receipt = (over: Partial<ReceiptLike> = {}): ReceiptLike => ({
  pricePaid: b(20),
  maxRebate: b(5),
  paid: BigInt(0),
  reserved: b(5),
  firstPoint: BigInt(1),
  purchaseTs: BigInt(1000),
  deadlineTs: BigInt(1600),
  status: "open",
  claimDelegate: null,
  ...over,
});
const point = (index: number, price: number, ts: number, source: PointLike["source"] = "store"): PointLike => ({
  index: BigInt(index),
  price: b(price),
  ts: BigInt(ts),
  source,
});

describe("vaultSplit", () => {
  it("splits the vault into reserved and available", () => {
    expect(vaultSplit(b(100), b(15))).toEqual({ total: b(100), reserved: b(15), available: b(85) });
  });
  it("floors available at 0 and waits for both values", () => {
    expect(vaultSplit(b(10), b(15))?.available).toBe(BigInt(0));
    expect(vaultSplit(null, b(1))).toBeNull();
    expect(vaultSplit(b(1), null)).toBeNull();
  });
});

describe("priceSeries", () => {
  it("sorts by time and appends a live step", () => {
    const s = priceSeries([point(1, 16, 200, "oracle"), point(0, 20, 100)], 300, b(16));
    expect(s.map((p) => [p.t, p.price, p.source])).toEqual([
      [100, 20, "store"],
      [200, 16, "oracle"],
      [300, 16, "now"],
    ]);
  });
  it("adds no live step before the clock runs or without points", () => {
    expect(priceSeries([point(0, 20, 100)], 0, b(20))).toHaveLength(1);
    expect(priceSeries([], 300, b(20))).toEqual([]);
  });
});

describe("releaseBuckets", () => {
  const grace = BigInt(30);
  it("buckets reserved amounts by time until deadline + grace", () => {
    const now = 1000;
    const out = releaseBuckets(
      [
        receipt({ deadlineTs: BigInt(900), reserved: b(2) }), // expirable already
        receipt({ deadlineTs: BigInt(1010), reserved: b(3) }), // 40 s left
        receipt({ deadlineTs: BigInt(1200), reserved: b(4) }), // 230 s left
        receipt({ status: "settled", reserved: b(9) }), // ignored
      ],
      grace,
      now,
    );
    expect(out.map((x) => [x.label, x.reserved, x.receipts])).toEqual([
      ["Now", b(2), 1],
      ["< 1 min", b(3), 1],
      ["1-5 min", b(4), 1],
    ]);
  });
  it("is empty when nothing is reserved", () => {
    expect(releaseBuckets([receipt({ reserved: BigInt(0) })], grace, 0)).toEqual([]);
  });
  it("moves a receipt into Now once its grace ends", () => {
    const r = [receipt({ deadlineTs: BigInt(1000) })];
    expect(releaseBuckets(r, grace, 1029).map((x) => x.label)).toEqual(["Now", "< 1 min"]);
    expect(releaseBuckets(r, grace, 1030).map((x) => x.label)).toEqual(["Now"]);
  });
});

describe("statusCounts", () => {
  it("splits open into claimable and open, and adds closed from events", () => {
    const points = [point(0, 20, 900), point(1, 16, 1100)];
    const counts = statusCounts(
      [
        receipt(), // point 1 is a drop inside the window: claimable
        receipt({ firstPoint: BigInt(2) }), // no eligible point: open
        receipt({ status: "settled" }),
        receipt({ status: "expired" }),
      ],
      points,
      1200,
      BigInt(30),
      2,
    );
    expect(Object.fromEntries(counts.map((c) => [c.status, c.count]))).toEqual({
      open: 1,
      claimable: 1,
      settled: 1,
      expired: 1,
      closed: 2,
    });
  });
});

describe("revenue and discountPct", () => {
  it("sums each receipt once, on-chain or closed", () => {
    const total = revenue(
      [
        { key: "a", pricePaid: b(20) },
        { key: "b", pricePaid: b(16) },
      ],
      [
        { receipt: "a", pricePaid: b(20) },
        { receipt: "c", pricePaid: b(20) },
      ],
    );
    expect(total).toBe(b(56));
  });
  it("counts rebates over the same receipts as revenue", () => {
    const paid = rebatesPaid(
      [
        { key: "a", paid: b(4) },
        { key: "b", paid: b(0) },
      ],
      [
        { receipt: "a" },
        { receipt: "c" },
        { receipt: "c" },
      ],
      [
        { receipt: "a", paid: b(9) }, // on-chain `paid` wins over events
        { receipt: "c", paid: b(4) },
        { receipt: "c", paid: b(2) }, // cumulative: the highest one counts, not the sum
        { receipt: "d", paid: b(4) }, // its buy is outside the window, so it is not in revenue either
      ],
    );
    expect(paid).toBe(b(8));
  });
  it("floors the discount to 2 decimals and is null without revenue", () => {
    expect(discountPct(b(4), b(56))).toBe(7.14);
    expect(discountPct(b(0), b(20))).toBe(0);
    expect(discountPct(b(1), BigInt(0))).toBeNull();
  });
});
