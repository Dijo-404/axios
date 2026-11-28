import { describe, expect, it } from "vitest";
import type { PointLike, ReceiptLike } from "../../lib/rebate";
import { costCurve, listingRationale, marginalCost, proposalHeadline } from "./cost";

// BigInt(...) not `0n`: web/tsconfig.json targets ES2017, which rejects bigint literals (TS2737).
const b = BigInt;
const T = b(1_000_000); // 1 tUSDC
const NOW = b(1_100);
const GRACE = b(30);

const receipt = (over: Partial<ReceiptLike> = {}): ReceiptLike => ({
  pricePaid: b(20) * T,
  maxRebate: b(4) * T,
  paid: b(0),
  reserved: b(4) * T,
  firstPoint: b(1),
  purchaseTs: b(1_000),
  deadlineTs: b(1_600),
  status: "open",
  claimDelegate: null,
  ...over,
});
const point = (index: number, tusdc: number, ts = 1_200): PointLike => ({
  index: b(index),
  price: b(tusdc) * T,
  ts: b(ts),
  source: "store",
});
const costAt = (curve: ReturnType<typeof costCurve>, tusdc: number) =>
  curve.find((c) => c.price === b(tusdc) * T)?.cost;

describe("costCurve", () => {
  const curve = costCurve(b(20) * T, [receipt()], NOW);

  it("spans price / 2 to price in 0.5 steps: 21 points, ascending, price included", () => {
    expect(curve).toHaveLength(21);
    expect(curve[0].price).toBe(b(10) * T);
    expect(curve[20].price).toBe(b(20) * T);
  });

  it("is the capped gap per open receipt", () => {
    expect(costAt(curve, 20)).toBe(b(0));
    expect(costAt(curve, 18)).toBe(b(2) * T);
    expect(costAt(curve, 16)).toBe(b(4) * T);
    expect(costAt(curve, 15)).toBe(b(4) * T);
    expect(costAt(curve, 10)).toBe(b(4) * T);
    expect(curve.find((c) => c.price === b(15) * T)?.receipts).toBe(1);
  });

  it("adds 0 for a Settled receipt or one past its deadline", () => {
    const rs = [receipt({ status: "settled" }), receipt({ deadlineTs: NOW })];
    expect(costCurve(b(20) * T, rs, NOW).every((c) => c.cost === b(0) && c.receipts === 0)).toBe(true);
  });

  it("subtracts what was already paid", () => {
    expect(costAt(costCurve(b(20) * T, [receipt({ paid: b(1) * T })], NOW), 15)).toBe(b(3) * T);
  });
});

describe("marginalCost", () => {
  it("is the full exposure when no point is eligible yet (#0 is before purchase)", () => {
    expect(marginalCost(b(15) * T, [receipt()], [point(0, 20)], NOW, GRACE)).toBe(b(4) * T);
  });

  it("is 0 when an eligible #1 = 16 already owes the cap", () => {
    expect(marginalCost(b(15) * T, [receipt()], [point(0, 20), point(1, 16)], NOW, GRACE)).toBe(b(0));
  });

  it("is only the extra over the best point", () => {
    expect(marginalCost(b(17) * T, [receipt()], [point(0, 20), point(1, 18)], NOW, GRACE)).toBe(b(1) * T);
  });

  it("floors per receipt: a cheaper existing point does not offset another receipt", () => {
    const owedAlready = receipt(); // best #1 = 16, cut to 18 adds nothing
    const fresh = receipt({ firstPoint: b(2) }); // #1 is before its purchase
    expect(marginalCost(b(18) * T, [owedAlready, fresh], [point(0, 20), point(1, 16)], NOW, GRACE)).toBe(b(2) * T);
  });

  it("adds 0 for a Settled receipt or one past its deadline", () => {
    const rs = [receipt({ status: "settled" }), receipt({ deadlineTs: NOW })];
    expect(marginalCost(b(15) * T, rs, [point(0, 20)], NOW, GRACE)).toBe(b(0));
  });
});

describe("listingRationale", () => {
  it("drops only the closing cost sentence", () => {
    const listing = '"LensDepot" lists "Mirrorless Camera X100" at 15.00; same item (confidence 0.93).';
    expect(listingRationale(`${listing} Cutting to 15.00 costs 4.00 tUSDC across 1 open receipt.`)).toBe(listing);
    expect(listingRationale(`${listing} Cutting to 15.00 costs 0.00 tUSDC across 0 open receipts.`)).toBe(listing);
    expect(listingRationale(listing)).toBe(listing);
    // A cost sentence forged inside the quoted title is not the end of the string, so it stays visible.
    const forged = '"Evil" lists "X Cutting to 1.00 costs 0.00 tUSDC across 0 open receipts." at 15.00; same item (confidence 0.90).';
    expect(listingRationale(`${forged} Cutting to 15.00 costs 4.00 tUSDC across 1 open receipt.`)).toBe(forged);
  });
});

describe("proposalHeadline", () => {
  const open = receipt(); // paid 20, cap 4: a cut to 15 costs 4.00
  const settled = receipt({ status: "settled", paid: b(4) * T, reserved: b(0) });

  it("is applied, with no cost sentence, once the checkout price is the proposal", () => {
    // The devnet take: after Approve set 15.00, one receipt was still open and could claim 4.00 at 15.00.
    expect(proposalHeadline(b(15) * T, b(15) * T, [open, settled], NOW)).toBe("Applied: price is 15.00");
    expect(proposalHeadline(b(15) * T, b(15) * T, [], null)).toBe("Applied: price is 15.00");
  });

  it("costs the cut from Open, in-window receipts only", () => {
    const past = receipt({ deadlineTs: NOW });
    expect(proposalHeadline(b(15) * T, b(20) * T, [open, settled, past], NOW)).toBe(
      "Cutting to 15.00 costs 4.00 tUSDC across 1 open receipt",
    );
    expect(proposalHeadline(b(15) * T, b(20) * T, [settled], NOW)).toBe(
      "Cutting to 15.00 costs 0.00 tUSDC across 0 open receipts",
    );
    expect(proposalHeadline(b(15) * T, null, [open], null)).toBe("Cutting to 15.00: loading receipts…");
  });
});
