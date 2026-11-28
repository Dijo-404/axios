"use server";

// Server Functions for the /claim page. Anchor stays on the server: its browser build has a
// `require("fs")` that Turbopack cannot resolve for client bundles without a next.config alias.

import { clusterApiUrl, Connection, PublicKey } from "@solana/web3.js";
import { fetchMerchant, fetchPricePoints, toPointLike, toReceiptLike } from "@/lib/accounts";
import { getReadonlyProgram } from "@/lib/program";
import type { PointLike, ReceiptLike } from "@/lib/rebate";
import { buildClaim, serializeTx } from "@/lib/tx";

export type ClaimData = {
  receipt: ReceiptLike;
  buyer: string;
  product: string;
  points: PointLike[];
  grace: bigint;
};

const program = () =>
  getReadonlyProgram(new Connection(process.env.NEXT_PUBLIC_RPC_URL || clusterApiUrl("devnet"), "confirmed"));

/** Receipt, its product's points and the merchant's grace, or null when the receipt does not exist. */
export async function readClaim(receipt: string): Promise<ClaimData | null> {
  const p = program();
  let key: PublicKey;
  try {
    key = new PublicKey(receipt);
  } catch {
    return null;
  }
  // A wallet, product or any non-Receipt account here is "no receipt", not a server error (that showed React #441).
  // RPC failures still throw.
  const info = await p.provider.connection.getAccountInfo(key, "confirmed");
  if (!info || !info.owner.equals(p.programId)) return null;
  let raw: Awaited<ReturnType<typeof p.account.receipt.fetch>>;
  try {
    raw = p.coder.accounts.decode("receipt", info.data);
  } catch {
    return null;
  }
  const [points, merchant] = await Promise.all([fetchPricePoints(p, raw.product), fetchMerchant(p, raw.merchant)]);
  if (!merchant) throw new Error(`Merchant ${raw.merchant.toBase58()} not found`);
  return {
    receipt: toReceiptLike(raw),
    buyer: raw.buyer.toBase58(),
    product: raw.product.toBase58(),
    points: points.map((pt) => toPointLike(pt.account)),
    grace: BigInt(merchant.claimGraceSecs.toString()),
  };
}

/** Unsigned base64 `claim` transaction, fee payer `signer`. No eligibility pre-check (D13): the program decides. */
export async function claimTx(receipt: string, signer: string, pointIndex: bigint): Promise<string> {
  const tx = await buildClaim({
    program: program(),
    signer: new PublicKey(signer),
    receipt: new PublicKey(receipt),
    pointIndex,
  });
  return serializeTx(tx);
}
