import { describe, expect, it } from "vitest";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  agentPolicyPda,
  merchantPda,
  pricePointPda,
  productPda,
  programId,
  receiptPda,
  skuBytes,
  u64le,
  vaultPda,
} from "./pda";
import {
  attestFloor,
  bestPoint,
  claimable,
  eligibility,
  maxRebate,
  rebateCost,
  type PointLike,
  type ReceiptLike,
} from "./rebate";

// BigInt(...) not `0n`: web/tsconfig.json targets ES2017, which rejects bigint literals (TS2737).
const b = BigInt;
const T = b(1_000_000); // 1 tUSDC in base units
const NOW = b(1_100);
const GRACE = b(30);

const base: ReceiptLike = {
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
const receipt = (over: Partial<ReceiptLike> = {}): ReceiptLike => ({ ...base, ...over });
const point = (index: bigint, tusdc: bigint, ts = b(1_200)): PointLike => ({
  index,
  price: tusdc * T,
  ts,
  source: "store",
});

describe("scenario table", () => {
  it("demo: point 16 pays 4", () => {
    const p = point(b(1), b(16));
    expect(eligibility(base, p, NOW, GRACE)).toEqual({ ok: true });
    expect(claimable(base, p)).toBe(b(4_000_000));
  });

  it("cap binds: point 12 pays 4 (gap 8)", () => {
    const p = point(b(1), b(12));
    expect(eligibility(base, p, NOW, GRACE)).toEqual({ ok: true });
    expect(claimable(base, p)).toBe(b(4_000_000));
  });

  it("partial then deeper: 18 pays 2, then 16 pays 2 more", () => {
    expect(claimable(base, point(b(1), b(18)))).toBe(b(2_000_000));
    const after = receipt({ paid: b(2) * T });
    const p = point(b(2), b(16));
    expect(eligibility(after, p, NOW, GRACE)).toEqual({ ok: true });
    expect(claimable(after, p)).toBe(b(2_000_000));
  });

  it("cut then restore: the older cut still counts", () => {
    const r = receipt({ firstPoint: b(0) });
    const points = [point(b(0), b(20)), point(b(1), b(16)), point(b(2), b(20))];
    const best = bestPoint(r, points, NOW, GRACE);
    expect(best?.index).toBe(b(1));
    expect(claimable(r, best!)).toBe(b(4_000_000));
  });

  it("price only rises: NoPriceDrop", () => {
    expect(eligibility(base, point(b(1), b(22)), NOW, GRACE)).toEqual({ ok: false, error: "NoPriceDrop" });
  });

  it("cut after the window: DropOutsideWindow", () => {
    expect(eligibility(base, point(b(1), b(16), base.deadlineTs), NOW, GRACE)).toEqual({
      ok: false,
      error: "DropOutsideWindow",
    });
  });

  it("second claim after settling: NotOpen", () => {
    expect(eligibility(receipt({ status: "settled" }), point(b(1), b(16)), NOW, GRACE)).toEqual({
      ok: false,
      error: "NotOpen",
    });
  });
});

describe("check order and boundaries", () => {
  it("index 0 with ts >= deadline gives PointBeforePurchase first", () => {
    expect(eligibility(base, point(b(0), b(16), base.deadlineTs), NOW, GRACE)).toEqual({
      ok: false,
      error: "PointBeforePurchase",
    });
  });

  it("settled receipt with a bad point gives NotOpen first", () => {
    expect(
      eligibility(receipt({ status: "settled" }), point(b(0), b(22), base.deadlineTs), NOW, GRACE),
    ).toEqual({ ok: false, error: "NotOpen" });
  });

  it("claim window closes exactly at deadline + grace", () => {
    const p = point(b(1), b(16));
    expect(eligibility(base, p, base.deadlineTs + GRACE - b(1), GRACE)).toEqual({ ok: true });
    expect(eligibility(base, p, base.deadlineTs + GRACE, GRACE)).toEqual({
      ok: false,
      error: "ClaimWindowClosed",
    });
  });

  it("D4: a worse point after paying gives NothingToClaim, never negative", () => {
    const r = receipt({ paid: b(2) * T });
    const p = point(b(1), b(19));
    expect(eligibility(r, p, NOW, GRACE)).toEqual({ ok: false, error: "NothingToClaim" });
    expect(claimable(r, p)).toBe(b(0));
  });
});

describe("bestPoint", () => {
  it("returns null when every point is ineligible", () => {
    const points = [point(b(0), b(10)), point(b(1), b(22)), point(b(2), b(16), base.deadlineTs)];
    expect(bestPoint(base, points, NOW, GRACE)).toBeNull();
  });

  it("picks the lowest price from unsorted input, lowest index on a tie", () => {
    const points = [point(b(3), b(18)), point(b(5), b(15)), point(b(1), b(17)), point(b(4), b(15)), point(b(2), b(19))];
    expect(bestPoint(base, points, NOW, GRACE)?.index).toBe(b(4));
  });
});

describe("rebateCost", () => {
  const all = [
    base,
    receipt({ status: "settled" }),
    receipt({ status: "expired" }),
    receipt({ deadlineTs: NOW - b(1) }),
  ];

  it("cutting to 15 costs 4 tUSDC across 1 open receipt", () => {
    expect(rebateCost(b(15) * T, all, NOW)).toEqual({ cost: b(4_000_000), receiptsAffected: 1 });
  });

  it("no cut costs nothing", () => {
    expect(rebateCost(b(20) * T, all, NOW)).toEqual({ cost: b(0), receiptsAffected: 0 });
  });
});

describe("maxRebate / attestFloor", () => {
  it("matches the demo numbers", () => {
    expect(maxRebate(b(20_000_000), 2000)).toBe(b(4_000_000));
    expect(attestFloor(b(20_000_000), 2000)).toBe(b(16_000_000));
    expect(b(15_000_000) < attestFloor(b(20_000_000), 2000)).toBe(true);
  });
});

describe("seed encoding", () => {
  it("skuBytes zero-pads to 16 and rejects longer", () => {
    expect(skuBytes("CAMKIT-01")).toEqual([67, 65, 77, 75, 73, 84, 45, 48, 49, 0, 0, 0, 0, 0, 0, 0]);
    expect(() => skuBytes("A".repeat(17))).toThrow();
  });

  it("u64le works without Buffer BigInt methods (browser polyfill)", () => {
    const proto = Buffer.prototype as unknown as Record<string, unknown>;
    const orig = proto.writeBigUInt64LE;
    delete proto.writeBigUInt64LE;
    try {
      expect(u64le(BigInt("0x0102030405060708")).toString("hex")).toBe("0807060504030201");
      expect(u64le(20_000_000).toString("hex")).toBe("002d310100000000");
    } finally {
      proto.writeBigUInt64LE = orig;
    }
  });

  it("u64le is 8-byte little-endian and range-checked", () => {
    expect(u64le(1).toString("hex")).toBe("0100000000000000");
    expect(u64le(b(2) ** b(64) - b(1)).toString("hex")).toBe("ffffffffffffffff");
    expect(() => u64le(-1)).toThrow();
    expect(() => u64le(b(2) ** b(64))).toThrow();
    expect(() => u64le(1.5)).toThrow();
  });
});

describe("PDAs", () => {
  const id = new PublicKey("11111111111111111111111111111112");
  const key = () => Keypair.generate().publicKey;
  const find = (seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, id);
  const s = (x: string) => Buffer.from(x);
  const [authority, merchant, product, buyer, agent] = [key(), key(), key(), key(), key()];

  it("each helper matches findProgramAddressSync with literal seeds", () => {
    expect(merchantPda(authority, id)).toEqual(find([s("merchant"), authority.toBuffer()]));
    expect(vaultPda(merchant, id)).toEqual(find([s("vault"), merchant.toBuffer()]));
    const sku = Buffer.from([67, 65, 77, 75, 73, 84, 45, 48, 49, 0, 0, 0, 0, 0, 0, 0]);
    expect(productPda(merchant, "CAMKIT-01", id)).toEqual(find([s("product"), merchant.toBuffer(), sku]));
    expect(productPda(merchant, skuBytes("CAMKIT-01"), id)).toEqual(productPda(merchant, "CAMKIT-01", id));
    expect(pricePointPda(product, 1, id)).toEqual(
      find([s("point"), product.toBuffer(), Buffer.from([1, 0, 0, 0, 0, 0, 0, 0])]),
    );
    expect(receiptPda(product, buyer, b(7), id)).toEqual(
      find([s("receipt"), product.toBuffer(), buyer.toBuffer(), Buffer.from([7, 0, 0, 0, 0, 0, 0, 0])]),
    );
    expect(agentPolicyPda(merchant, agent, id)).toEqual(
      find([s("agent"), merchant.toBuffer(), agent.toBuffer()]),
    );
  });

  it("programId reads NEXT_PUBLIC_PROGRAM_ID and defaults the helpers", () => {
    const prev = process.env.NEXT_PUBLIC_PROGRAM_ID;
    try {
      process.env.NEXT_PUBLIC_PROGRAM_ID = "";
      expect(() => programId()).toThrow("NEXT_PUBLIC_PROGRAM_ID is not set");
      process.env.NEXT_PUBLIC_PROGRAM_ID = id.toBase58();
      expect(programId().equals(id)).toBe(true);
      expect(merchantPda(authority)).toEqual(merchantPda(authority, id));
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_PROGRAM_ID;
      else process.env.NEXT_PUBLIC_PROGRAM_ID = prev;
    }
  });
});
