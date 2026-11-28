import {
  createActionHeaders,
  type ActionError,
  type ActionGetResponse,
  type ActionPostResponse,
} from "@solana/actions";
import { clusterApiUrl, Connection, PublicKey } from "@solana/web3.js";
import { fetchMerchant, fetchPricePoints, toPointLike, toReceiptLike, type Receipt } from "@/lib/accounts";
import { getReadonlyProgram } from "@/lib/program";
import { bestPoint, claimable, eligibility, type PointLike, type ReceiptLike } from "@/lib/rebate";
import { buildClaim, serializeTx } from "@/lib/tx";

// No `runtime` / `dynamic` exports: next.config enables cacheComponents, which removes both
// (Next 16 route segment config). Reading params / req.url already makes these handlers per request.

// Repeated in app/actions.json/route.ts: a route file may only export HTTP methods and segment config.
// actionVersion is the @solana/actions-spec version installed with @solana/actions 1.6.6.
const HEADERS = createActionHeaders({ chainId: "devnet", actionVersion: "2.4" });

type Ctx = { params: Promise<{ receipt: string }> };

const ZERO = BigInt(0);
const BASE = BigInt(1_000_000); // tUSDC has 6 decimals

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function fail(message: string, status: number): Response {
  return json({ message } satisfies ActionError, status);
}

/** Whole tUSDC without trailing zeros: 20_000_000n -> "20", 4_500_000n -> "4.5". */
function tusdc(base: bigint): string {
  const frac = (base % BASE).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${base / BASE}.${frac}` : `${base / BASE}`;
}

function parseKey(s: unknown): PublicKey | null {
  if (typeof s !== "string") return null;
  try {
    return new PublicKey(s);
  } catch {
    return null;
  }
}

/** Why nothing is claimable: eligibility() of the cheapest point at or after first_point (D4). */
function reason(r: ReceiptLike, points: PointLike[], now: bigint, grace: bigint): string {
  const after = points.filter((p) => p.index >= r.firstPoint);
  const cheapest = after.reduce<PointLike | null>(
    (a, p) => (!a || p.price < a.price || (p.price === a.price && p.index < a.index) ? p : a),
    null,
  );
  if (!cheapest) return "no price drop since purchase";
  const e = eligibility(r, cheapest, now, grace);
  if (e.ok) return "nothing to claim";
  switch (e.error) {
    case "NotOpen":
      return r.status === "settled" ? "already settled" : "expired";
    case "PointBeforePurchase":
      return "no price drop since purchase";
    case "DropOutsideWindow":
      return "price dropped after the protection window";
    case "ClaimWindowClosed":
      return "claim period closed";
    case "NoPriceDrop":
      return "no price drop yet";
    case "NothingToClaim":
      return "already claimed in full";
  }
}

/** Receipt, its best point and claimable amount, or an error Response. */
async function load(ctx: Ctx) {
  const key = parseKey((await ctx.params).receipt);
  if (!key) return fail("Invalid receipt address", 400);
  const program = getReadonlyProgram(
    new Connection(process.env.NEXT_PUBLIC_RPC_URL || clusterApiUrl("devnet"), "confirmed"),
  );
  const raw: Receipt | null = await program.account.receipt.fetchNullable(key, "confirmed").catch((e: unknown) => {
    // Some other account lives there: a wrong address (404), not a server error. RPC errors still throw (500).
    if (e instanceof Error && e.message === "Invalid account discriminator") return null;
    throw e;
  });
  if (!raw) return fail("Receipt not found (closed or wrong address)", 404);
  const [pointAccounts, merchant] = await Promise.all([
    fetchPricePoints(program, raw.product),
    fetchMerchant(program, raw.merchant),
  ]);
  if (!merchant) throw new Error(`Merchant ${raw.merchant.toBase58()} not found`);
  const r = toReceiptLike(raw);
  const points = pointAccounts.map((p) => toPointLike(p.account));
  const now = BigInt(Math.floor(Date.now() / 1000));
  const grace = BigInt(merchant.claimGraceSecs.toString());
  const best = bestPoint(r, points, now, grace);
  const amount = best ? claimable(r, best) : ZERO;
  return { program, key, raw, r, best, amount, why: () => reason(r, points, now, grace) };
}

export async function GET(req: Request, ctx: Ctx): Promise<Response> {
  try {
    const l = await load(ctx);
    if (l instanceof Response) return l;
    const paid = `Paid ${tusdc(l.r.pricePaid)} · `;
    const body: ActionGetResponse = {
      type: "action",
      icon: new URL("/icon.png", req.url).toString(),
      title: "Claim your Axios rebate",
      ...(l.best && l.amount > ZERO
        ? {
            description: `${paid}lowest price ${tusdc(l.best.price)} · claimable ${tusdc(l.amount)} tUSDC`,
            label: `Claim ${tusdc(l.amount)} tUSDC`,
          }
        : { description: paid + l.why(), label: "Nothing to claim", disabled: true }),
    };
    return json(body);
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}

export async function POST(req: Request, ctx: Ctx): Promise<Response> {
  try {
    const body: unknown = await req.json().catch(() => null);
    const account = parseKey((body as { account?: unknown } | null)?.account);
    if (!account) return fail("Invalid account: expected a base58 public key", 400);
    const l = await load(ctx);
    if (l instanceof Response) return l;
    const delegate = l.r.claimDelegate;
    if (!account.equals(l.raw.buyer) && account.toBase58() !== delegate) {
      return fail("Only the buyer or its Claim Keeper delegate can claim this receipt", 403);
    }
    if (!l.best || l.amount === ZERO) return fail(`Nothing to claim: ${l.why()}`, 400);
    const tx = await buildClaim({ program: l.program, signer: account, receipt: l.key, pointIndex: l.best.index });
    if (!tx.feePayer?.equals(account)) throw new Error("claim transaction feePayer is not the requesting account");
    const res: ActionPostResponse = {
      type: "transaction",
      transaction: serializeTx(tx),
      message: `Claiming ${tusdc(l.amount)} tUSDC against price point #${l.best.index}`,
    };
    return json(res);
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}

export function OPTIONS(): Response {
  return new Response(null, { headers: HEADERS });
}
