import { clusterApiUrl, Connection, PublicKey } from "@solana/web3.js";
import { fetchProduct } from "@/lib/accounts";
import { formatTusdc } from "@/lib/format";
import { getReadonlyProgram } from "@/lib/program";
import { maxRebate } from "@/lib/rebate";
import { buildBuy, serializeTx } from "@/lib/tx";

// Solana Pay transaction request (not the Actions format: no `type` field in the POST response).
// No `runtime` / `dynamic` exports: next.config enables cacheComponents, which removes both
// (Next 16 route segment config). Reading params / req.url already makes these handlers per request.

type Ctx = { params: Promise<{ product: string }> };

function fail(message: string, status: number): Response {
  return Response.json({ message }, { status });
}

function parseKey(s: unknown): PublicKey | null {
  if (typeof s !== "string") return null;
  try {
    return new PublicKey(s);
  } catch {
    return null;
  }
}

export async function GET(req: Request, ctx: Ctx): Promise<Response> {
  if (!parseKey((await ctx.params).product)) return fail("Invalid product address", 400);
  return Response.json({ label: "Axios", icon: new URL("/icon.png", req.url).toString() });
}

export async function POST(req: Request, ctx: Ctx): Promise<Response> {
  try {
    const productKey = parseKey((await ctx.params).product);
    if (!productKey) return fail("Invalid product address", 400);
    const body: unknown = await req.json().catch(() => null);
    const account = parseKey((body as { account?: unknown } | null)?.account);
    if (!account) return fail("Invalid account: expected a base58 public key", 400);

    const program = getReadonlyProgram(
      new Connection(process.env.NEXT_PUBLIC_RPC_URL || clusterApiUrl("devnet"), "confirmed"),
    );
    // Decoding throws on a wallet or another non-Product account.
    // shortcut: an RPC failure here also maps to 404; split it out if wallets ever surface the wrong error.
    const product = await fetchProduct(program, productKey).catch(() => null);
    if (!product) return fail("Product not found", 404);
    if (!product.active) return fail("This product is not on sale", 400);

    // The same price goes to expected_price and the message, so the wallet shows the price the program enforces.
    const tx = await buildBuy({
      program,
      buyer: account,
      product: productKey,
      expectedPrice: product.price,
      claimDelegate: null, // D8: no Claim Keeper opt-in from the QR; opt in later on /receipts.
    });
    const price = BigInt(product.price.toString());
    const sku = Buffer.from(product.sku).toString("utf8").replace(/\0+$/, "");
    return Response.json({
      transaction: serializeTx(tx),
      message: `Buy ${sku} for ${formatTusdc(price)} tUSDC · up to ${formatTusdc(maxRebate(price, product.capBps))} tUSDC back if the price drops`,
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}
