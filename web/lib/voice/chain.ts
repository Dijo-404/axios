// Server-side, read-only chain lookups for the voice routes. Kept apart so tests can mock them.
import { Connection, PublicKey } from "@solana/web3.js";
import { fetchMerchant, fetchProduct } from "../accounts";
import { getReadonlyProgram } from "../program";
import { serverRpcUrl } from "@/lib/rpc";

const program = () => getReadonlyProgram(new Connection(serverRpcUrl(), "confirmed"));

/** Merchant.authority of NEXT_PUBLIC_MERCHANT (the Merchant PDA, D7). Throws when it cannot be read. */
export async function merchantAuthority(): Promise<PublicKey> {
  const merchant = await fetchMerchant(program(), new PublicKey(process.env.NEXT_PUBLIC_MERCHANT ?? ""));
  if (!merchant) throw new Error("merchant account not found");
  return merchant.authority;
}

/** Current Product.price of NEXT_PUBLIC_PRODUCT in base units, or null when it cannot be read. Context for the model only. */
export async function productPrice(): Promise<bigint | null> {
  try {
    const product = await fetchProduct(program(), new PublicKey(process.env.NEXT_PUBLIC_PRODUCT ?? ""));
    return product ? BigInt(product.price.toString()) : null;
  } catch {
    return null;
  }
}
