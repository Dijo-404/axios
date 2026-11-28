import { describe, expect, it } from "vitest";
import type { PointLike, ReceiptLike } from "../../lib/rebate";
import { claimDisabledReason } from "./claimReason";

const b = BigInt; // ES2017 target: no bigint literals
const T = b(1_000_000);
const receipt: ReceiptLike = {
  pricePaid: b(20) * T,
  maxRebate: b(4) * T,
  paid: b(0),
  reserved: b(4) * T,
  firstPoint: b(1),
  purchaseTs: b(1_000),
  deadlineTs: b(1_600),
  status: "open",
  claimDelegate: null,
};
const point = (index: number, price: number, ts: number): PointLike => ({
  index: b(index),
  price: b(price) * T,
  ts: b(ts),
  source: "store",
});

describe("claimDisabledReason", () => {
  it("no point since purchase", () => {
    expect(claimDisabledReason(receipt, [point(0, 10, 900)], b(1_100), b(30))).toBe("No price drop since purchase");
  });

  it("explains the cheapest point since purchase, in D4 order", () => {
    // #0 is before purchase and ignored; #2 (16) is cheapest but after the deadline.
    const pts = [point(0, 10, 900), point(1, 21, 1_100), point(2, 16, 1_700)];
    expect(claimDisabledReason(receipt, pts, b(1_700), b(300))).toMatch(/\(DropOutsideWindow\)$/);
    expect(claimDisabledReason(receipt, [point(1, 21, 1_100)], b(1_100), b(30))).toMatch(/\(NoPriceDrop\)$/);
    expect(claimDisabledReason(receipt, [point(1, 16, 1_100)], b(1_700), b(30))).toMatch(/\(ClaimWindowClosed\)$/);
  });

  it("settled receipt reports NotOpen", () => {
    const settled = { ...receipt, status: "settled" as const, paid: b(4) * T, reserved: b(0) };
    expect(claimDisabledReason(settled, [point(1, 16, 1_100)], b(1_100), b(30))).toMatch(/\(NotOpen\)$/);
  });
});
