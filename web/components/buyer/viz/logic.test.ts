import { describe, expect, it } from "vitest";
import { bestPoint, type PointLike, type ReceiptLike } from "../../../lib/rebate";
import { lowestInWindow, ringPhase, span, windowShare } from "./logic";

const B = (n: number) => BigInt(n);
const receipt = (o: Partial<ReceiptLike> = {}): ReceiptLike => ({
  pricePaid: B(20_000_000),
  maxRebate: B(4_000_000),
  paid: B(0),
  reserved: B(4_000_000),
  firstPoint: B(1),
  purchaseTs: B(1000),
  deadlineTs: B(1600),
  status: "open",
  claimDelegate: null,
  ...o,
});
const point = (index: number, price: number, ts: number): PointLike => ({
  index: B(index),
  price: B(price),
  ts: B(ts),
  source: "store",
});

describe("span", () => {
  it("formats seconds, minutes and hours", () => {
    expect(span(30)).toBe("30 s");
    expect(span(600)).toBe("10 min");
    expect(span(90)).toBe("1 min 30 s");
    expect(span(7200)).toBe("2 h");
    expect(span(3900)).toBe("1 h 5 min");
  });
});

describe("windowShare", () => {
  it("clamps to 0.6..0.8 and defaults while grace loads", () => {
    expect(windowShare(600, 30)).toBe(0.8);
    expect(windowShare(600, 600)).toBe(0.6);
    expect(windowShare(600, 250)).toBeCloseTo(600 / 850);
    expect(windowShare(600, null)).toBe(0.75);
  });
});

describe("lowestInWindow", () => {
  it("skips points before purchase, after the deadline and at or above the price paid", () => {
    const points = [
      point(0, 10_000_000, 900), // before purchase
      point(1, 18_000_000, 1100),
      point(2, 16_000_000, 1200),
      point(3, 12_000_000, 1700), // after the deadline
      point(4, 21_000_000, 1300), // a rise
    ];
    expect(lowestInWindow(receipt(), points)?.index).toBe(B(2));
    expect(lowestInWindow(receipt(), [point(4, 21_000_000, 1300)])).toBeNull();
  });

  it("still finds the best point of a settled, fully paid receipt, which bestPoint skips", () => {
    // The devnet take: buyer 2 paid 20, Claim Keeper claimed 4 against #3, receipt Settled.
    const settled = receipt({ status: "settled", paid: B(4_000_000), reserved: B(0) });
    const points = [
      point(0, 20_000_000, 900),
      point(1, 16_000_000, 1100),
      point(2, 20_000_000, 1200),
      point(3, 15_000_000, 1300),
    ];
    expect(bestPoint(settled, points, B(1300), B(30))).toBeNull();
    expect(lowestInWindow(settled, points)).toMatchObject({ index: B(3), price: B(15_000_000) });
  });
});

describe("ringPhase", () => {
  it("counts down the window, then the claim period, then closes", () => {
    expect(ringPhase(receipt(), B(1300), B(30))).toMatchObject({ left: 300, total: 600, value: "5:00", kind: "window" });
    expect(ringPhase(receipt(), B(1610), B(30))).toMatchObject({ left: 20, total: 30, kind: "claim" });
    expect(ringPhase(receipt(), B(1700), B(30))).toMatchObject({ left: 0, kind: "closed", caption: "claim period over" });
    expect(ringPhase(receipt({ status: "settled" }), B(1300), B(30))).toMatchObject({ kind: "closed", caption: "settled" });
  });
});
