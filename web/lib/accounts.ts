import type { BN, IdlAccounts, Program, ProgramAccount } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import { getAccount } from "@solana/spl-token";
import type { Axios } from "./idl/axios";
import { agentPolicyPda, vaultPda } from "./pda";
import type { PointLike, ReceiptLike } from "./rebate";

type Accounts = IdlAccounts<Axios>;
export type Merchant = Accounts["merchant"];
export type Product = Accounts["product"];
export type AgentPolicy = Accounts["agentPolicy"];
export type AgentBudget = Accounts["agentBudget"];
export type Receipt = Accounts["receipt"];
export type PricePoint = Accounts["pricePoint"];

// Anchor adds the discriminator filter itself; `bytes` must be base58.
const memcmp = (offset: number, key: PublicKey) => ({ memcmp: { offset, bytes: key.toBase58() } });

/** `merchant` is the Merchant PDA (D7). */
export function fetchMerchant(program: Program<Axios>, merchant: PublicKey): Promise<Merchant | null> {
  return program.account.merchant.fetchNullable(merchant, "confirmed");
}

/** SPL token amount held by vaultPda(merchant). */
export async function fetchVaultAmount(program: Program<Axios>, merchant: PublicKey): Promise<bigint> {
  const vault = vaultPda(merchant, program.programId)[0];
  return (await getAccount(program.provider.connection, vault, "confirmed")).amount;
}

export function fetchProduct(program: Program<Axios>, product: PublicKey): Promise<Product | null> {
  return program.account.product.fetchNullable(product, "confirmed");
}

/** Every Product listed under the Merchant PDA `merchant` (merchant sits at offset 8). */
export function fetchProductsByMerchant(program: Program<Axios>, merchant: PublicKey): Promise<ProgramAccount<Product>[]> {
  return program.account.product.all([memcmp(8, merchant)]);
}

export function fetchAgentPolicy(
  program: Program<Axios>,
  merchant: PublicKey,
  agent: PublicKey,
): Promise<AgentPolicy | null> {
  const policy = agentPolicyPda(merchant, agent, program.programId)[0];
  return program.account.agentPolicy.fetchNullable(policy, "confirmed");
}

export function fetchReceiptsByBuyer(program: Program<Axios>, buyer: PublicKey): Promise<ProgramAccount<Receipt>[]> {
  return program.account.receipt.all([memcmp(72, buyer)]);
}

export function fetchReceiptsByProduct(
  program: Program<Axios>,
  product: PublicKey,
): Promise<ProgramAccount<Receipt>[]> {
  return program.account.receipt.all([memcmp(40, product)]);
}

/** Receipts of `product` whose claim_delegate is `keeper`, any status. */
export function fetchDelegatedReceipts(
  program: Program<Axios>,
  keeper: PublicKey,
  product: PublicKey,
): Promise<ProgramAccount<Receipt>[]> {
  return program.account.receipt.all([memcmp(170, keeper), memcmp(40, product)]);
}

/** Every point of `product`, index ascending (getProgramAccounts has no fixed order). */
export async function fetchPricePoints(
  program: Program<Axios>,
  product: PublicKey,
): Promise<ProgramAccount<PricePoint>[]> {
  const points = await program.account.pricePoint.all([memcmp(8, product)]);
  return points.sort((a, b) => a.account.index.cmp(b.account.index));
}

const big = (bn: BN) => BigInt(bn.toString());

// Fieldless enums decode as `{ settled: {} }`; a u8 field decodes as a number. Accept both.
function enumName<T extends string>(v: unknown, names: readonly T[]): T {
  const name = typeof v === "number" ? names[v] : Object.keys(v as object)[0]?.toLowerCase();
  if (!names.includes(name as T)) throw new Error(`Unknown enum value ${JSON.stringify(v)}`);
  return name as T;
}

const RECEIPT_STATUS = ["open", "settled", "expired"] as const;
const PRICE_SOURCE = ["store", "oracle"] as const;

export function toReceiptLike(account: Receipt): ReceiptLike {
  return {
    pricePaid: big(account.pricePaid),
    maxRebate: big(account.maxRebate),
    paid: big(account.paid),
    reserved: big(account.reserved),
    firstPoint: big(account.firstPoint),
    purchaseTs: big(account.purchaseTs),
    deadlineTs: big(account.deadlineTs),
    status: enumName(account.status, RECEIPT_STATUS),
    // Pubkey::default() means no delegate (D8).
    claimDelegate: account.claimDelegate.equals(PublicKey.default) ? null : account.claimDelegate.toBase58(),
  };
}

export function toPointLike(account: PricePoint): PointLike {
  return {
    index: big(account.index),
    price: big(account.price),
    ts: big(account.ts),
    source: enumName(account.source, PRICE_SOURCE),
  };
}
