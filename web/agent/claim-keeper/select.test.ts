import { describe, expect, it } from "vitest";
import type { PointLike, ReceiptLike } from "../../lib/rebate";
import { explainClaims, finalSweepAt, selectClaims, type DelegatedReceipt } from "./select";

// BigInt(...) not `0n`: web/tsconfig.json targets ES2017, which rejects bigint literals (TS2737).
const b = BigInt;
const T = b(1_000_000); // 1 tUSDC in base units
const K = "Keeper1111111111111111111111111111111111111";
const OTHER = "Other11111111111111111111111111111111111111";
const PRODUCT = "Product1111111111111111111111111111111111111";
const NOW = b(1_100);
const GRACE = b(30);
const DEADLINE = b(1_600);

// P 20, R 4, firstPoint 1, delegate K.
const receipt = (over: Partial<ReceiptLike> = {}): ReceiptLike => ({
  pricePaid: b(20) * T,
  maxRebate: b(4) * T,
  paid: b(0),
  reserved: b(4) * T,
  firstPoint: b(1),
  purchaseTs: b(1_000),
  deadlineTs: DEADLINE,
  status: "open",
  claimDelegate: K,
  ...over,
});
const point = (index: number, tusdc: number, ts = b(1_200)): PointLike => ({
  index: b(index),
  price: b(tusdc) * T,
  ts,
  source: "store",
});
const delegated = (r: ReceiptLike): DelegatedReceipt => ({ pubkey: "R1", product: PRODUCT, buyer: "B1", receipt: r });

const select = (r: ReceiptLike, points: PointLike[], now = NOW) =>
  selectClaims({
    receipts: [delegated(r)],
    pointsByProduct: new Map([[PRODUCT, points]]),
    keeper: K,
    now,
    graceSecs: GRACE,
  });

describe("selectClaims", () => {
  it("claims 4 with the post-purchase drop, skipping the pre-purchase point", () => {
    expect(select(receipt(), [point(0, 20), point(1, 16)])).toEqual([
      { receipt: "R1", product: PRODUCT, buyer: "B1", pointIndex: b(1), amount: b(4_000_000) },
    ]);
  });

  it("picks the cheapest eligible point", () => {
    const plans = select(receipt(), [point(1, 18), point(2, 16)]);
    expect(plans.map((p) => [p.pointIndex, p.amount])).toEqual([[b(2), b(4) * T]]);
  });

  it("makes no plan when the best point is already fully paid", () => {
    expect(select(receipt({ paid: b(2) * T }), [point(1, 18)])).toEqual([]);
  });

  it("claims only the remainder of an incremental claim", () => {
    expect(select(receipt({ paid: b(2) * T }), [point(1, 18), point(2, 16)])[0].amount).toBe(b(2) * T);
  });

  it("skips receipts delegated to someone else or to nobody", () => {
    expect(select(receipt({ claimDelegate: OTHER }), [point(1, 16)])).toEqual([]);
    expect(select(receipt({ claimDelegate: null }), [point(1, 16)])).toEqual([]);
  });

  it("skips Settled and Expired receipts", () => {
    expect(select(receipt({ status: "settled" }), [point(1, 16)])).toEqual([]);
    expect(select(receipt({ status: "expired" }), [point(1, 16)])).toEqual([]);
  });

  it("ignores a point at or after deadlineTs", () => {
    expect(select(receipt(), [point(1, 16, DEADLINE)])).toEqual([]);
    expect(select(receipt(), [point(1, 18), point(2, 16, DEADLINE)])[0].pointIndex).toBe(b(1));
  });

  it("makes no plan once the claim period has closed", () => {
    expect(select(receipt(), [point(1, 16)], DEADLINE + GRACE)).toEqual([]);
    expect(select(receipt(), [point(1, 16)], DEADLINE + GRACE - b(1))).toHaveLength(1);
  });

  it("makes no plan when the product has no points loaded", () => {
    expect(
      selectClaims({ receipts: [delegated(receipt())], pointsByProduct: new Map(), keeper: K, now: NOW, graceSecs: GRACE }),
    ).toEqual([]);
  });

  it("uses each receipt's own product points", () => {
    const plans = selectClaims({
      receipts: [
        { pubkey: "R1", product: "P1", buyer: "B1", receipt: receipt() },
        { pubkey: "R2", product: "P2", buyer: "B2", receipt: receipt() },
      ],
      pointsByProduct: new Map([
        ["P1", [point(1, 16)]],
        ["P2", [point(1, 20)]],
      ]),
      keeper: K,
      now: NOW,
      graceSecs: GRACE,
    });
    expect(plans.map((p) => p.receipt)).toEqual(["R1"]);
  });
});

describe("finalSweepAt", () => {
  it("is 2 minutes before deadlineTs + grace", () => {
    expect(finalSweepAt(receipt(), GRACE)).toBe(DEADLINE + b(30) - b(120));
  });
});

// The --once summary: every checked receipt is either a plan or a skip with a reason.
describe("explainClaims", () => {
  const explain = (rs: DelegatedReceipt[], points: PointLike[], now = NOW) =>
    explainClaims({ receipts: rs, pointsByProduct: new Map([[PRODUCT, points]]), keeper: K, now, graceSecs: GRACE });
  const at = (pubkey: string, r: ReceiptLike): DelegatedReceipt => ({ pubkey, product: PRODUCT, buyer: "B1", receipt: r });

  it("splits receipts into plans and reasoned skips", () => {
    const { plans, skipped } = explain(
      [
        at("R1", receipt()),
        at("R2", receipt({ status: "settled" })),
        at("R3", receipt({ claimDelegate: OTHER })),
        at("R4", receipt({ paid: b(4) * T })),
      ],
      [point(1, 16)],
    );
    expect(plans.map((p) => p.receipt)).toEqual(["R1"]);
    expect(skipped).toEqual([
      { receipt: "R2", buyer: "B1", reason: "receipt is settled" },
      { receipt: "R3", buyer: "B1", reason: "not delegated to this keeper" },
      { receipt: "R4", buyer: "B1", reason: "no eligible price point (NothingToClaim)" },
    ]);
  });

  it("names the program's eligibility errors, or a missing price feed", () => {
    expect(explain([at("R1", receipt())], [point(0, 16), point(1, 20)]).skipped[0].reason).toBe(
      "no eligible price point (PointBeforePurchase, NoPriceDrop)",
    );
    expect(explain([at("R1", receipt())], [point(1, 16)], DEADLINE + GRACE).skipped[0].reason).toBe(
      "no eligible price point (ClaimWindowClosed)",
    );
    expect(explain([at("R1", receipt())], []).skipped[0].reason).toBe("no price points");
  });

  it("agrees with selectClaims", () => {
    const rs = [at("R1", receipt()), at("R2", receipt({ paid: b(2) * T }))];
    expect(explain(rs, [point(1, 16)]).plans).toEqual(
      selectClaims({ receipts: rs, pointsByProduct: new Map([[PRODUCT, [point(1, 16)]]]), keeper: K, now: NOW, graceSecs: GRACE }),
    );
  });
});
