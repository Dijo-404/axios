import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { parseProductParam, resolveShopProduct } from "./shop";

const key = () => Keypair.generate().publicKey;

describe("parseProductParam", () => {
  it("accepts a base58 public key, trimmed", () => {
    const k = key();
    expect(parseProductParam(` ${k.toBase58()} `)?.equals(k)).toBe(true);
  });

  it("rejects missing, short, long and non-base58 text", () => {
    for (const s of [null, undefined, "", "   ", "abc", "0".repeat(44), "O".repeat(43), "1".repeat(45), "not a key at all, really not a key"]) {
      expect(parseProductParam(s)).toBeNull();
    }
  });
});

describe("resolveShopProduct", () => {
  const merchant = key();
  const fallback = key();
  const param = key();
  const base = { param, fallback, merchant, account: { merchant }, loading: false };

  it("uses the param once it decodes as a Product of this merchant", () => {
    expect(resolveShopProduct(base)).toBe("param");
  });

  it("waits while the param loads", () => {
    expect(resolveShopProduct({ ...base, account: null, loading: true })).toBe("pending");
  });

  it("falls back for no param, the default itself, not found, or another merchant", () => {
    expect(resolveShopProduct({ ...base, param: null })).toBe("default");
    expect(resolveShopProduct({ ...base, param: fallback })).toBe("default");
    expect(resolveShopProduct({ ...base, account: null })).toBe("default");
    expect(resolveShopProduct({ ...base, account: { merchant: key() } })).toBe("default");
    expect(resolveShopProduct({ ...base, merchant: null })).toBe("default");
  });
});
