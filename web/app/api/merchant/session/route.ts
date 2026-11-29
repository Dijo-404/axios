import { clusterApiUrl, Connection, PublicKey } from "@solana/web3.js";
import { fetchProduct } from "../../../../lib/accounts";
import { sessionPda } from "../../../../lib/pda";
import { getReadonlyProgram } from "../../../../lib/program";
import { lowestSessionPrice, sessionBlocked, toSessionRules } from "../../../../lib/session";

// GET ?account=<wallet>: that wallet's PriceSession on the configured merchant, for the Seeker app's session-key card.
// Amounts are base-unit strings (u64), times are unix seconds. Relative imports so vitest resolves them.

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

export async function GET(req: Request): Promise<Response> {
  try {
    const account = parseKey(new URL(req.url).searchParams.get("account"));
    if (!account) return fail("Invalid account: expected a base58 public key", 400);
    const merchantKey = parseKey(process.env.NEXT_PUBLIC_MERCHANT);
    const productKey = parseKey(process.env.NEXT_PUBLIC_PRODUCT);
    if (!merchantKey || !productKey) return fail("Set NEXT_PUBLIC_MERCHANT and NEXT_PUBLIC_PRODUCT", 500);

    const program = getReadonlyProgram(
      new Connection(process.env.NEXT_PUBLIC_RPC_URL || clusterApiUrl("devnet"), "confirmed"),
    );
    const [session, product] = await Promise.all([
      program.account.priceSession
        .fetchNullable(sessionPda(merchantKey, account, program.programId)[0], "confirmed")
        .catch(() => null),
      fetchProduct(program, productKey).catch(() => null),
    ]);
    if (!session) return fail("No session key for this wallet", 404);
    if (!product || !product.merchant.equals(merchantKey)) return fail("Product not found", 404);

    const r = toSessionRules(session);
    const price = BigInt(product.price.toString());
    const now = BigInt(Math.floor(Date.now() / 1000));
    const blocked = sessionBlocked(r, now);
    // Ended = revoked, expired or used up; a cooldown passes on its own.
    const ended = sessionBlocked({ ...r, cooldownSecs: BigInt(0) }, now);
    return Response.json(
      {
        status: ended ? "ended" : blocked ? "cooldown" : "ready",
        reason: blocked,
        price: price.toString(),
        lowest: lowestSessionPrice(r, price).toString(),
        maxCutBps: r.maxCutBps,
        minPrice: r.minPrice.toString(),
        expiresAt: Number(r.expiresAt),
        cooldownSecs: Number(r.cooldownSecs),
        nextAt: Number(r.lastSetTs + r.cooldownSecs),
        uses: r.uses,
        maxUses: r.maxUses,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}
