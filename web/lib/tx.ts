import { BN, type Program } from "@anchor-lang/core";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { PublicKey, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import type { Axios } from "./idl/axios";
import { agentBudgetPda, agentPolicyPda, pricePointPda, productPda, receiptPda, sessionPda, skuBytes } from "./pda";

export type U64 = bigint | number | BN;
type P = Program<Axios>;

const bn = (x: U64) => new BN(x.toString());
const big = (x: U64) => BigInt(x.toString());

/** Wrap one instruction in a transaction with `feePayer` and a fresh 'confirmed' blockhash. */
async function toTx(program: P, feePayer: PublicKey, ix: Promise<TransactionInstruction>): Promise<Transaction> {
  const instruction = await ix;
  const { blockhash, lastValidBlockHeight } = await program.provider.connection.getLatestBlockhash("confirmed");
  return new Transaction({ feePayer, blockhash, lastValidBlockHeight }).add(instruction);
}

/** 8 random bytes read as u64 LE. */
export function randomNonce(): bigint {
  return new DataView(globalThis.crypto.getRandomValues(new Uint8Array(8)).buffer).getBigUint64(0, true);
}

/** Base64 wire format for a wallet to sign (Blink, Solana Pay). */
export function serializeTx(tx: Transaction): string {
  return tx.serialize({ requireAllSignatures: false }).toString("base64");
}

export async function buildBuy(p: {
  program: P;
  buyer: PublicKey;
  product: PublicKey;
  expectedPrice?: U64;
  nonce?: U64;
  claimDelegate?: PublicKey | null;
}): Promise<Transaction> {
  const { program, buyer, product } = p;
  const prod = await program.account.product.fetch(product, "confirmed");
  const m = await program.account.merchant.fetch(prod.merchant, "confirmed");
  const buyerAta = getAssociatedTokenAddressSync(m.mint, buyer);
  // The program rejects this as ConstraintDuplicateMutableAccount on `proceeds`; say why before the wallet opens.
  if (buyerAta.equals(m.proceeds)) throw new Error("This is the store's own wallet, so it can't buy here. Switch to a buyer wallet.");
  const nonce = p.nonce ?? randomNonce();
  const ix = program.methods
    .buy(bn(nonce), bn(p.expectedPrice ?? prod.price), p.claimDelegate ?? null)
    .accountsStrict({
      buyer,
      merchant: prod.merchant,
      product,
      vault: m.vault,
      buyerAta,
      proceeds: m.proceeds,
      receipt: receiptPda(product, buyer, big(nonce), program.programId)[0],
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return toTx(program, buyer, ix);
}

/** Never pre-checks status or eligibility (D13): the program decides. */
export async function buildClaim(p: {
  program: P;
  signer: PublicKey;
  receipt: PublicKey;
  pointIndex: U64;
}): Promise<Transaction> {
  const { program, signer, receipt } = p;
  const r = await program.account.receipt.fetch(receipt, "confirmed");
  const m = await program.account.merchant.fetch(r.merchant, "confirmed");
  const ix = program.methods
    .claim()
    .accountsStrict({
      signer,
      merchant: r.merchant,
      product: r.product,
      vault: m.vault,
      receipt,
      point: pricePointPda(r.product, big(p.pointIndex), program.programId)[0],
      // ATA of receipt.buyer, never the signer, so a delegate cannot redirect the payout.
      buyerAta: getAssociatedTokenAddressSync(m.mint, r.buyer),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  return toTx(program, signer, ix);
}

export async function buildSetClaimDelegate(p: {
  program: P;
  buyer: PublicKey;
  receipt: PublicKey;
  delegate: PublicKey | null;
}): Promise<Transaction> {
  const { program, buyer, receipt } = p;
  const r = await program.account.receipt.fetch(receipt, "confirmed");
  const ix = program.methods
    .setClaimDelegate(p.delegate)
    .accountsStrict({ buyer, merchant: r.merchant, receipt })
    .instruction();
  return toTx(program, buyer, ix);
}

export async function buildCloseReceipt(p: {
  program: P;
  closer: PublicKey;
  receipt: PublicKey;
}): Promise<Transaction> {
  const { program, closer, receipt } = p;
  const r = await program.account.receipt.fetch(receipt, "confirmed");
  const ix = program.methods
    .closeReceipt()
    .accountsStrict({ closer, merchant: r.merchant, buyer: r.buyer, receipt })
    .instruction();
  return toTx(program, closer, ix);
}

export async function buildExpire(p: { program: P; cranker: PublicKey; receipt: PublicKey }): Promise<Transaction> {
  const { program, cranker, receipt } = p;
  const r = await program.account.receipt.fetch(receipt, "confirmed");
  const ix = program.methods.expire().accountsStrict({ cranker, merchant: r.merchant, receipt }).instruction();
  return toTx(program, cranker, ix);
}

/** Reads `point_count` at build time: rebuild if another point lands before send. */
export async function buildSetPrice(p: {
  program: P;
  authority: PublicKey;
  product: PublicKey;
  newPrice: U64;
}): Promise<Transaction> {
  const { program, authority, product } = p;
  const prod = await program.account.product.fetch(product, "confirmed");
  const ix = program.methods
    .setPrice(bn(p.newPrice))
    .accountsStrict({
      authority,
      merchant: prod.merchant,
      product,
      point: pricePointPda(product, big(prod.pointCount), program.programId)[0],
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return toTx(program, authority, ix);
}

export async function buildSetTerms(p: {
  program: P;
  authority: PublicKey;
  product: PublicKey;
  capBps: number;
  windowSecs: U64;
  active: boolean;
}): Promise<Transaction> {
  const { program, authority, product } = p;
  const prod = await program.account.product.fetch(product, "confirmed");
  const ix = program.methods
    .setTerms(p.capBps, bn(p.windowSecs), p.active)
    .accountsStrict({ authority, merchant: prod.merchant, product })
    .instruction();
  return toTx(program, authority, ix);
}

export async function buildFundVault(p: {
  program: P;
  funder: PublicKey;
  merchant: PublicKey;
  amount: U64;
}): Promise<Transaction> {
  const { program, funder, merchant } = p;
  const m = await program.account.merchant.fetch(merchant, "confirmed");
  const ix = program.methods
    .fundVault(bn(p.amount))
    .accountsStrict({
      funder,
      merchant,
      vault: m.vault,
      funderAta: getAssociatedTokenAddressSync(m.mint, funder),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  return toTx(program, funder, ix);
}

export async function buildWithdrawAvailable(p: {
  program: P;
  authority: PublicKey;
  merchant: PublicKey;
  amount: U64;
}): Promise<Transaction> {
  const { program, authority, merchant } = p;
  const m = await program.account.merchant.fetch(merchant, "confirmed");
  const ix = program.methods
    .withdrawAvailable(bn(p.amount))
    .accountsStrict({ authority, merchant, vault: m.vault, proceeds: m.proceeds, tokenProgram: TOKEN_PROGRAM_ID })
    .instruction();
  return toTx(program, authority, ix);
}

/** Reads `point_count` at build time: rebuild if another point lands before send. */
export async function buildAttestPrice(p: {
  program: P;
  agent: PublicKey;
  product: PublicKey;
  observed: U64;
  evidence: Uint8Array | number[];
}): Promise<Transaction> {
  const { program, agent, product } = p;
  if (p.evidence.length !== 32) throw new Error(`buildAttestPrice: evidence must be 32 bytes, got ${p.evidence.length}`);
  const prod = await program.account.product.fetch(product, "confirmed");
  const policy = agentPolicyPda(prod.merchant, agent, program.programId)[0];
  const ix = program.methods
    .attestPrice(bn(p.observed), Array.from(p.evidence))
    .accountsStrict({
      agent,
      merchant: prod.merchant,
      product,
      policy,
      point: pricePointPda(product, big(prod.pointCount), program.programId)[0],
      systemProgram: SystemProgram.programId,
      agentBudget: agentBudgetPda(policy, program.programId)[0],
    })
    .instruction();
  return toTx(program, agent, ix);
}

export async function buildUpdateAgent(p: {
  program: P;
  authority: PublicKey;
  merchant: PublicKey;
  agent: PublicKey;
  maxDropBps: number;
  cooldownSecs: U64;
  active: boolean;
}): Promise<Transaction> {
  const { program, authority, merchant } = p;
  const ix = program.methods
    .updateAgent(p.maxDropBps, bn(p.cooldownSecs), p.active)
    .accountsStrict({
      authority,
      merchant,
      policy: agentPolicyPda(merchant, p.agent, program.programId)[0],
    })
    .instruction();
  return toTx(program, authority, ix);
}

/** Merchant authority (a wallet or a Squads vault) grants `sessionKey` bounded price changes. */
export async function buildGrantSession(p: {
  program: P;
  authority: PublicKey;
  merchant: PublicKey;
  sessionKey: PublicKey;
  maxCutBps: number;
  minPrice: U64;
  expiresAt: U64;
  cooldownSecs: U64;
  /** 0 = unlimited. */
  maxUses: number;
}): Promise<Transaction> {
  const { program, authority, merchant, sessionKey } = p;
  const ix = program.methods
    .grantSession(sessionKey, p.maxCutBps, bn(p.minPrice), bn(p.expiresAt), bn(p.cooldownSecs), p.maxUses)
    .accountsStrict({
      authority,
      merchant,
      session: sessionPda(merchant, sessionKey, program.programId)[0],
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return toTx(program, authority, ix);
}

export async function buildRevokeSession(p: {
  program: P;
  authority: PublicKey;
  merchant: PublicKey;
  sessionKey: PublicKey;
}): Promise<Transaction> {
  const { program, authority, merchant } = p;
  const ix = program.methods
    .revokeSession()
    .accountsStrict({ authority, merchant, session: sessionPda(merchant, p.sessionKey, program.programId)[0] })
    .instruction();
  return toTx(program, authority, ix);
}

/** Signed and paid by the session key; same PricePoint and PriceSet event as set_price. */
export async function buildSetPriceSession(p: {
  program: P;
  sessionKey: PublicKey;
  product: PublicKey;
  newPrice: U64;
}): Promise<Transaction> {
  const { program, sessionKey, product } = p;
  const prod = await program.account.product.fetch(product, "confirmed");
  const ix = program.methods
    .setPriceSession(bn(p.newPrice))
    .accountsStrict({
      sessionKey,
      merchant: prod.merchant,
      session: sessionPda(prod.merchant, sessionKey, program.programId)[0],
      product,
      point: pricePointPda(product, big(prod.pointCount), program.programId)[0],
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return toTx(program, sessionKey, ix);
}

/** Merchant-only: create or update the agent's on-chain exposure cap (AgentBudget). */
export async function buildSetAgentBudget(p: {
  program: P;
  authority: PublicKey;
  merchant: PublicKey;
  agent: PublicKey;
  maxReserved: U64;
  maxAttestsPerDay: number;
}): Promise<Transaction> {
  const { program, authority, merchant } = p;
  const policy = agentPolicyPda(merchant, p.agent, program.programId)[0];
  const ix = program.methods
    .setAgentBudget(bn(p.maxReserved), p.maxAttestsPerDay)
    .accountsStrict({
      authority,
      merchant,
      policy,
      budget: agentBudgetPda(policy, program.programId)[0],
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return toTx(program, authority, ix);
}

/** Merchant authority lists a new Product at ["product", merchant, sku] with its listing point #0. */
export async function buildListProduct(p: {
  program: P;
  authority: PublicKey;
  merchant: PublicKey;
  /** At most 16 UTF-8 bytes; zero-padded on-chain. */
  sku: string;
  /** tUSDC base units (6 decimals). */
  price: U64;
  capBps: number;
  windowSecs: U64;
}): Promise<Transaction> {
  const { program, authority, merchant } = p;
  const sku = skuBytes(p.sku);
  const product = productPda(merchant, sku, program.programId)[0];
  const ix = program.methods
    .listProduct(sku, bn(p.price), p.capBps, bn(p.windowSecs))
    .accountsStrict({
      authority,
      merchant,
      product,
      point: pricePointPda(product, 0, program.programId)[0],
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return toTx(program, authority, ix);
}
