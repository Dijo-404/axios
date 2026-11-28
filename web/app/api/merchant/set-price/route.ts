import { clusterApiUrl, Connection, PublicKey } from "@solana/web3.js";
import { fetchMerchant, fetchProduct } from "../../../../lib/accounts";
import { formatTusdc } from "../../../../lib/format";
import { getReadonlyProgram } from "../../../../lib/program";
import { buildSetPrice, serializeTx } from "../../../../lib/tx";

// Transaction request for the Seeker app's merchant mode: body { account, price } -> unsigned set_price.
// No `runtime` / `dynamic` exports: next.config enables cacheComponents, which removes both (Next 16).
// Relative imports so vitest resolves them.

const BASE = BigInt(1_000_000);
const CENT = BigInt(10_000);
const MAX = BigInt(1_000_000) * BASE;

function fail(message: string, status: number): Response {
  return Response.json({ message }, { status });
}

/** tUSDC with at most 2 decimals, > 0 and <= 1,000,000, as base units; null otherwise. Accepts "16", "16.5", 16.5. */
function parsePrice(v: unknown): bigint | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(String(v).trim());
  if (!m) return null;
  const base = BigInt(m[1]) * BASE + BigInt((m[2] ?? "").padEnd(2, "0")) * CENT;
  return base > BigInt(0) && base <= MAX ? base : null;
}

function parseKey(s: unknown): PublicKey | null {
  if (typeof s !== "string") return null;
  try {
    return new PublicKey(s);
  } catch {
    return null;
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => null)) as { account?: unknown; price?: unknown } | null;
    const account = parseKey(body?.account);
    if (!account) return fail("Invalid account: expected a base58 public key", 400);
    const price = parsePrice(body?.price);
    if (price === null) return fail("Invalid price: expected tUSDC above 0, at most 2 decimals, up to 1000000", 400);

    const merchantKey = parseKey(process.env.NEXT_PUBLIC_MERCHANT);
    const productKey = parseKey(process.env.NEXT_PUBLIC_PRODUCT);
    if (!merchantKey || !productKey) return fail("Set NEXT_PUBLIC_MERCHANT and NEXT_PUBLIC_PRODUCT", 500);

    const program = getReadonlyProgram(
      new Connection(process.env.NEXT_PUBLIC_RPC_URL || clusterApiUrl("devnet"), "confirmed"),
    );
    // Read-only checks so a wallet never gets a transaction the program will reject.
    // shortcut: an RPC failure here also maps to 404, as in /api/pay; split it out if wallets surface the wrong error.
    const [merchant, product] = await Promise.all([
      fetchMerchant(program, merchantKey).catch(() => null),
      fetchProduct(program, productKey).catch(() => null),
    ]);
    if (!merchant) return fail("Merchant not found", 404);
    if (!product || !product.merchant.equals(merchantKey)) return fail("Product not found", 404);
    // Compare with Merchant.authority, never with the Merchant PDA (D7).
    if (!merchant.authority.equals(account)) return fail("Only the merchant authority can set the price", 403);
    // set_price to the current price fails with InvalidPrice (D3).
    if (BigInt(product.price.toString()) === price) return fail(`The price is already ${formatTusdc(price)} tUSDC`, 400);

    const tx = await buildSetPrice({ program, authority: account, product: productKey, newPrice: price });
    const sku = Buffer.from(product.sku).toString("utf8").replace(/\0+$/, "");
    return Response.json({ transaction: serializeTx(tx), message: `Set ${sku} price to ${formatTusdc(price)} tUSDC` });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}
