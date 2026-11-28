import { describe, expect, it } from "vitest";
import type { PointLike, ReceiptLike } from "../rebate";
import { confirmLine, exposure } from "./exposure";

const b = BigInt;
const T = b(1_000_000); // 1 tUSDC
const NOW = b(1_100);
const GRACE = b(30);

const receipt = (over: Partial<ReceiptLike> = {}): ReceiptLike => ({
  pricePaid: b(20) * T,
  maxRebate: b(5) * T, // 25% cap
  paid: b(0),
  reserved: b(5) * T,
  firstPoint: b(1),
  purchaseTs: b(1_000),
  deadlineTs: b(1_600),
  status: "open",
  claimDelegate: null,
  ...over,
});
const point = (index: number, tusdc: number): PointLike => ({ index: b(index), price: b(tusdc) * T, ts: b(1_050), source: "store" });

describe("voice confirmation exposure", () => {
  it("one open receipt at 20.00: a cut to 16.00 costs exactly 4.00", () => {
    const e = exposure(b(16) * T, [receipt()], [], NOW, GRACE);
    expect(e).toEqual({ cost: b(4) * T, receipts: 1, marginal: b(4) * T });
    expect(confirmLine(b(16) * T, b(20) * T, e)).toBe(
      "Cutting to 16.00 costs 4.00 tUSDC across 1 open receipt. Sign to confirm.",
    );
  });

  it("caps at max_rebate, subtracts what was paid, and skips settled or past-deadline receipts", () => {
    const receipts = [
      receipt(), // 20 -> 10: gap 10, capped at 5
      receipt({ paid: b(1) * T }), // 5 - 1 = 4
      receipt({ status: "settled" }),
      receipt({ deadlineTs: NOW }), // window over
    ];
    const e = exposure(b(10) * T, receipts, [], NOW, GRACE);
    expect(e.cost).toBe(b(9) * T);
    expect(e.receipts).toBe(2);
    expect(confirmLine(b(10) * T, b(20) * T, e)).toBe(
      "Cutting to 10.00 costs 9.00 tUSDC across 2 open receipts. Sign to confirm.",
    );
  });

  it("marginal counts only what goes beyond the receipt's best existing point", () => {
    // An eligible point at 18 already owes 2; a cut to 16 adds 2 more.
    const e = exposure(b(16) * T, [receipt()], [point(1, 18)], NOW, GRACE);
    expect(e.cost).toBe(b(4) * T);
    expect(e.marginal).toBe(b(2) * T);
  });

  it("a raise costs nothing, and the current price is flagged", () => {
    const up = exposure(b(22) * T, [receipt()], [], NOW, GRACE);
    expect(up).toEqual({ cost: b(0), receipts: 0, marginal: b(0) });
    expect(confirmLine(b(22) * T, b(20) * T, up)).toBe("Raising to 22.00 costs 0.00 tUSDC across 0 open receipts. Sign to confirm.");
    expect(confirmLine(b(20) * T, b(20) * T, up)).toBe("The price is already 20.00.");
  });
});
