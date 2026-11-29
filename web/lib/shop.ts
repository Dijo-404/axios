import { PublicKey } from "@solana/web3.js";
import { productPda } from "./pda";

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
  account: { merchant: PublicKey; sku: number[] } | null;
  loading: boolean;
  programId?: PublicKey;
}): "param" | "pending" | "default" {
  if (!p.param || (p.fallback && p.param.equals(p.fallback))) return "default";
  if (p.loading) return "pending";
  if (!p.account || !p.merchant || !p.account.merchant.equals(p.merchant)) return "default";
  // The address must be the program's PDA for this merchant and SKU. Only the program can create that account, so
  // a look-alike account owned by someone else (same bytes, any owner) can't be shown as a product.
  try {
    return productPda(p.merchant, Array.from(p.account.sku), p.programId)[0].equals(p.param) ? "param" : "default";
  } catch {
    return "default";
  }
}
