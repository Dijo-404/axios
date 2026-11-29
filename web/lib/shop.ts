import { PublicKey } from "@solana/web3.js";

/** `?product=` as a base58 public key, or null for missing / malformed text. */
export function parseProductParam(raw: string | null | undefined): PublicKey | null {
  const s = raw?.trim();
  // A base58 32-byte key is 32 to 44 characters; anything else is not a product address.
  if (!s || s.length < 32 || s.length > 44) return null;
  try {
    return new PublicKey(s);
  } catch {
    return null;
  }
}

/**
 * Which product /shop shows: the `?product=` one only once it decoded as a Product of `merchant`,
 * "pending" while it loads, else the NEXT_PUBLIC_PRODUCT default.
 */
export function resolveShopProduct(p: {
  param: PublicKey | null;
  fallback: PublicKey | null;
  merchant: PublicKey | null;
  account: { merchant: PublicKey } | null;
  loading: boolean;
}): "param" | "pending" | "default" {
  if (!p.param || (p.fallback && p.param.equals(p.fallback))) return "default";
  if (p.loading) return "pending";
  return p.account && p.merchant && p.account.merchant.equals(p.merchant) ? "param" : "default";
}
