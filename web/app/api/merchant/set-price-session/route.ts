import { clusterApiUrl, Connection, PublicKey } from "@solana/web3.js";
import { fetchProduct } from "../../../../lib/accounts";
import { formatTusdc } from "../../../../lib/format";
import { sessionPda } from "../../../../lib/pda";
import { getReadonlyProgram } from "../../../../lib/program";
import { sessionCutError, toSessionRules } from "../../../../lib/session";
import { buildSetPriceSession, serializeTx } from "../../../../lib/tx";

// Transaction request for the Seeker app as a session key: body { account, price } -> unsigned set_price_session,
// signed and paid by the session key. Same input rules as /api/merchant/set-price. Relative imports so vitest resolves them.

const BASE = BigInt(1_000_000);
const CENT = BigInt(10_000);
const MAX = BigInt(1_000_000) * BASE;

function fail(message: string, status: number): Response {
  return Response.json({ message }, { status });
}

/** tUSDC with at most 2 decimals, > 0 and <= 1,000,000, as base units; null otherwise. */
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
    const body = (await req.json().catch(() => null)) as {
      account?: unknown;
      price?: unknown;
    } | null;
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
    const sessionKey = sessionPda(merchantKey, account, program.programId)[0];
    // shortcut: an RPC failure here also maps to 404, as in /api/merchant/set-price.
    const [session, product] = await Promise.all([
      program.account.priceSession.fetchNullable(sessionKey, "confirmed").catch(() => null),
      fetchProduct(program, productKey).catch(() => null),
    ]);
    if (!session) return fail("No session key for this wallet", 404);
    if (!product || !product.merchant.equals(merchantKey)) return fail("Product not found", 404);

    const current = BigInt(product.price.toString());
    const now = BigInt(Math.floor(Date.now() / 1000));
    const why = sessionCutError(toSessionRules(session), current, price, now);
    if (why) return fail(why, 400);

    const tx = await buildSetPriceSession({
      program,
      sessionKey: account,
      product: productKey,
      newPrice: price,
    });
    const sku = Buffer.from(product.sku).toString("utf8").replace(/\0+$/, "");
    return Response.json({
      transaction: serializeTx(tx),
      message: `Cut ${sku} price to ${formatTusdc(price)} tUSDC with the session key`,
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}
