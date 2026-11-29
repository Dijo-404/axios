import { describe, expect, it } from "vitest";
import { BN } from "@anchor-lang/core";
import { Keypair } from "@solana/web3.js";
import {
  capPctToBps,
  cutBps,
  evidenceHex,
  lastClaimSigners,
  positiveAmount,
  roleOf,
  skuError,
  summarizeEvent,
  toAmountInput,
  windowMinToSecs,
} from "./logic";

const big = (n: number | string) => BigInt(n);
const [buyer, keeper, receiptA, receiptB] = Array.from({ length: 4 }, () => Keypair.generate().publicKey);

describe("toAmountInput", () => {
  it("round-trips exact base units", () => {
    expect(toAmountInput(big(196_000_000))).toBe("196");
    expect(toAmountInput(big(3_333_333))).toBe("3.333333");
    expect(toAmountInput(big(10_000))).toBe("0.01");
    expect(toAmountInput(big(0))).toBe("0");
    expect(positiveAmount(toAmountInput(big(3_333_333)))).toBe(big(3_333_333));
  });
});

describe("positiveAmount", () => {
  it("rejects zero, empty and invalid", () => {
    expect(positiveAmount("0")).toBeNull();
    expect(positiveAmount("")).toBeNull();
    expect(positiveAmount("1.2345678")).toBeNull();
    expect(positiveAmount("16.4")).toBe(big(16_400_000));
  });
});

describe("evidenceHex", () => {
  it("is null for a zero hash, hex otherwise", () => {
    expect(evidenceHex(new Array(32).fill(0))).toBeNull();
    const hex = evidenceHex([0xab, 0x01, ...new Array(30).fill(0)]);
    expect(hex).toHaveLength(64);
    expect(hex!.slice(0, 8)).toBe("ab010000");
  });
});

describe("summarizeEvent", () => {
  it("picks the amount and signer field per event", () => {
    const set = summarizeEvent({ name: "PriceSet", data: { authority: buyer, newPrice: new BN(16_000_000) } });
    expect(set).toEqual({ amount: big(16_000_000), signer: buyer.toBase58() });
    const closed = summarizeEvent({ name: "ReceiptClosed", data: { closer: keeper } });
    expect(closed).toEqual({ amount: null, signer: keeper.toBase58() });
    expect(summarizeEvent({ name: "Unknown", data: {} })).toEqual({ amount: null, signer: null });
  });
});

describe("lastClaimSigners", () => {
  it("keeps the newest claim per receipt (history is newest first)", () => {
    const claim = (receipt: typeof buyer, signer: typeof buyer) => ({
      name: "RebateClaimed",
      data: { receipt, signer, payout: new BN(1) },
    });
    const map = lastClaimSigners([
      claim(receiptA, keeper),
      { name: "PriceSet", data: {} },
      claim(receiptA, buyer),
      claim(receiptB, buyer),
    ]);
    expect(map.get(receiptA.toBase58())).toBe(keeper.toBase58());
    expect(map.get(receiptB.toBase58())).toBe(buyer.toBase58());
    expect(map.size).toBe(2);
  });
});

describe("roleOf", () => {
  it("returns the first matching role", () => {
    const k = keeper.toBase58();
    expect(roleOf(k, [["Claim Keeper", k], ["buyer", k]])).toBe("Claim Keeper");
    expect(roleOf(k, [["merchant", null], ["buyer", buyer.toBase58()]])).toBeNull();
  });
});

describe("cutBps", () => {
  it("maps percent to bps and rejects out-of-range text", () => {
    expect(cutBps("10")).toBe(1000);
    expect(cutBps("12.5")).toBe(1250);
    expect(cutBps("100")).toBe(10_000);
    expect(cutBps("")).toBeNull();
    expect(cutBps("-1")).toBeNull();
    expect(cutBps("101")).toBeNull();
    expect(cutBps("abc")).toBeNull();
  });
});

describe("list product inputs", () => {
  it("skuError: 1..16 UTF-8 bytes", () => {
    expect(skuError("CAMKIT-02")).toBeNull();
    expect(skuError("A".repeat(16))).toBeNull();
    expect(skuError("  ")).toBe("Enter a SKU.");
    expect(skuError("A".repeat(17))).toMatch("Max 16 bytes");
    expect(skuError("\u00e9".repeat(9))).toMatch("18"); // 2 bytes each
  });

  it("capPctToBps: 0.01..50 %", () => {
    expect(capPctToBps("20")).toBe(2000);
    expect(capPctToBps("0.01")).toBe(1);
    expect(capPctToBps("50")).toBe(5000);
    for (const s of ["", "0", "50.01", "-1", "x"]) expect(capPctToBps(s)).toBeNull();
  });

  it("windowMinToSecs: 1 min..90 days", () => {
    expect(windowMinToSecs("10")).toBe(600);
    expect(windowMinToSecs("1")).toBe(60);
    expect(windowMinToSecs(String(90 * 1440))).toBe(90 * 86400);
    for (const s of ["", "0.5", String(90 * 1440 + 1), "x"]) expect(windowMinToSecs(s)).toBeNull();
  });
});
