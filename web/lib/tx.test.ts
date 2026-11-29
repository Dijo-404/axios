import { describe, expect, it } from "vitest";
import { BN, Program, type BorshInstructionCoder, type Provider } from "@anchor-lang/core";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Keypair, PublicKey, SystemProgram, Transaction, type Connection } from "@solana/web3.js";
import idl from "./idl/axios.json";
import type { Axios } from "./idl/axios";
import { agentBudgetPda, agentPolicyPda, merchantPda, pricePointPda, productPda, receiptPda, sessionPda, vaultPda } from "./pda";
import {
  buildAttestPrice,
  buildBuy,
  buildClaim,
  buildCloseReceipt,
  buildExpire,
  buildFundVault,
  buildGrantSession,
  buildListProduct,
  buildRevokeSession,
  buildSetAgentBudget,
  buildSetClaimDelegate,
  buildSetPrice,
  buildSetPriceSession,
  buildSetTerms,
  buildUpdateAgent,
  buildWithdrawAvailable,
  randomNonce,
  serializeTx,
} from "./tx";

// Read-only Program over a fake connection: account fetches come from `store`, no RPC.
const BLOCKHASH = Keypair.generate().publicKey.toBase58();
const store = new Map<string, Buffer>();
const connection = {
  getAccountInfoAndContext: async (addr: PublicKey) => {
    const data = store.get(addr.toBase58());
    return { context: { slot: 1 }, value: data ? { data, owner: program.programId, lamports: 1, executable: false } : null };
  },
  getLatestBlockhash: async () => ({ blockhash: BLOCKHASH, lastValidBlockHeight: 4242 }),
} as unknown as Connection;
const program = new Program<Axios>(idl as Axios, { connection } as Provider);
const pid = program.programId;

const key = () => Keypair.generate().publicKey;
const authority = key();
const buyer = key();
const delegate = key();
const agent = key();
const mint = key();
const proceeds = getAssociatedTokenAddressSync(mint, authority); // as on devnet: the authority's own ATA
const [merchant] = merchantPda(authority, pid);
const [vault] = vaultPda(merchant, pid);
const [product] = productPda(merchant, "SKU-1", pid);
const NONCE = BigInt(77);
const [receipt] = receiptPda(product, buyer, NONCE, pid);
const POINT_COUNT = 3;

const n = (x: number | bigint) => new BN(x.toString());
async function put(name: "merchant" | "product" | "receipt", addr: PublicKey, data: object) {
  store.set(addr.toBase58(), await program.coder.accounts.encode(name, data));
}
const ready = (async () => {
  await put("merchant", merchant, {
    authority, mint, vault, proceeds, reserved: n(0), totalPaid: n(0), claimGraceSecs: n(86400), bump: 255, vaultBump: 254,
  });
  await put("product", product, {
    merchant, sku: Array(16).fill(0), price: n(20_000_000), capBps: 2000, windowSecs: n(600), pointCount: n(POINT_COUNT), active: true, bump: 253,
  });
  await put("receipt", receipt, {
    merchant, product, buyer, nonce: n(NONCE), pricePaid: n(20_000_000), maxRebate: n(4_000_000), paid: n(0), reserved: n(4_000_000),
    firstPoint: n(0), purchaseTs: n(1), deadlineTs: n(2), status: { settled: {} }, bump: 252, claimDelegate: delegate,
  });
})();

/** Checks the tx envelope + serialize round trip; returns decoded ix name, args, account keys. */
async function check(build: Promise<Transaction>, payer: PublicKey) {
  await ready;
  const tx = await build;
  for (const t of [tx, Transaction.from(Buffer.from(serializeTx(tx), "base64"))]) {
    expect(t.feePayer?.equals(payer)).toBe(true);
    expect(t.recentBlockhash).toBe(BLOCKHASH);
    expect(t.instructions).toHaveLength(1);
    expect(t.instructions[0].programId.equals(pid)).toBe(true);
  }
  expect(tx.lastValidBlockHeight).toBe(4242);
  const ix = tx.instructions[0];
  const decoded = (program.coder.instruction as BorshInstructionCoder).decode(ix.data)!;
  // Normalise BN/PublicKey args to strings for comparison.
  const args = Object.fromEntries(
    Object.entries(decoded.data).map(([k, v]: [string, unknown]) => [k, v instanceof BN || v instanceof PublicKey ? String(v) : v]),
  );
  return { name: decoded.name, args, keys: ix.keys.map((k) => k.pubkey.toBase58()) };
}
const b58 = (...ks: PublicKey[]) => ks.map((k) => k.toBase58());

describe("tx builders", () => {
  it("buildBuy defaults nonce, expectedPrice and claimDelegate", async () => {
    const r = await check(buildBuy({ program, buyer, product }), buyer);
    expect(r.name).toBe("buy");
    expect(r.args.expectedPrice).toBe("20000000");
    expect(r.args.claimDelegate).toBeNull();
    const [rcpt] = receiptPda(product, buyer, BigInt(r.args.nonce as string), pid);
    expect(r.keys).toEqual(
      b58(buyer, merchant, product, vault, getAssociatedTokenAddressSync(mint, buyer), proceeds, rcpt, TOKEN_PROGRAM_ID, SystemProgram.programId),
    );
  });

  it("buildBuy refuses the store's own wallet (its ATA is proceeds)", async () => {
    await ready;
    await expect(buildBuy({ program, buyer: authority, product })).rejects.toThrow("store's own wallet");
  });

  it("buildBuy passes explicit nonce, price and delegate", async () => {
    const r = await check(buildBuy({ program, buyer, product, nonce: NONCE, expectedPrice: n(19), claimDelegate: delegate }), buyer);
    expect(r.args).toEqual({ nonce: "77", expectedPrice: "19", claimDelegate: delegate.toBase58() });
    expect(r.keys[6]).toBe(receipt.toBase58());
  });

  it("buildClaim uses receipt.buyer's ATA and the given point, even for a delegate signer on a Settled receipt", async () => {
    const r = await check(buildClaim({ program, signer: delegate, receipt, pointIndex: 1 }), delegate);
    expect(r.name).toBe("claim");
    expect(r.keys).toEqual(
      b58(delegate, merchant, product, vault, receipt, pricePointPda(product, 1, pid)[0], getAssociatedTokenAddressSync(mint, buyer), TOKEN_PROGRAM_ID),
    );
  });

  it("buildSetClaimDelegate passes null for None", async () => {
    const r = await check(buildSetClaimDelegate({ program, buyer, receipt, delegate: null }), buyer);
    expect(r).toMatchObject({ name: "setClaimDelegate", args: { delegate: null }, keys: b58(buyer, merchant, receipt) });
  });

  it("buildCloseReceipt sends rent to receipt.buyer", async () => {
    const closer = key();
    const r = await check(buildCloseReceipt({ program, closer, receipt }), closer);
    expect(r).toMatchObject({ name: "closeReceipt", keys: b58(closer, merchant, buyer, receipt) });
  });

  it("buildListProduct derives product from merchant + padded sku and point #0", async () => {
    const r = await check(
      buildListProduct({ program, authority, merchant, sku: "CAMKIT-02", price: 15_000_000, capBps: 2000, windowSecs: 600 }),
      authority,
    );
    const [prod] = productPda(merchant, "CAMKIT-02", pid);
    expect(r.name).toBe("listProduct");
    expect(r.args).toMatchObject({ price: "15000000", capBps: 2000, windowSecs: "600" });
    expect(r.args.sku).toEqual([...Buffer.from("CAMKIT-02"), ...Array(7).fill(0)]);
    expect(r.keys).toEqual(b58(authority, merchant, prod, pricePointPda(prod, 0, pid)[0], SystemProgram.programId));
  });

  it("buildListProduct rejects a SKU over 16 bytes", async () => {
    await expect(
      buildListProduct({ program, authority, merchant, sku: "X".repeat(17), price: 1, capBps: 1, windowSecs: 60 }),
    ).rejects.toThrow("max 16");
  });

  it("buildExpire", async () => {
    const cranker = key();
    const r = await check(buildExpire({ program, cranker, receipt }), cranker);
    expect(r).toMatchObject({ name: "expire", keys: b58(cranker, merchant, receipt) });
  });

  it("buildSetPrice creates the point at product.point_count", async () => {
    const r = await check(buildSetPrice({ program, authority, product, newPrice: BigInt(16_000_000) }), authority);
    expect(r).toMatchObject({ name: "setPrice", args: { newPrice: "16000000" } });
    expect(r.keys).toEqual(b58(authority, merchant, product, pricePointPda(product, POINT_COUNT, pid)[0], SystemProgram.programId));
  });

  it("buildSetTerms", async () => {
    const r = await check(buildSetTerms({ program, authority, product, capBps: 2000, windowSecs: 60, active: true }), authority);
    expect(r).toMatchObject({ name: "setTerms", args: { capBps: 2000, windowSecs: "60", active: true }, keys: b58(authority, merchant, product) });
  });

  it("buildFundVault uses the funder's ATA", async () => {
    const funder = key();
    const r = await check(buildFundVault({ program, funder, merchant, amount: 5 }), funder);
    expect(r).toMatchObject({ name: "fundVault", args: { amount: "5" } });
    expect(r.keys).toEqual(b58(funder, merchant, vault, getAssociatedTokenAddressSync(mint, funder), TOKEN_PROGRAM_ID));
  });

  it("buildWithdrawAvailable", async () => {
    const r = await check(buildWithdrawAvailable({ program, authority, merchant, amount: 1 }), authority);
    expect(r).toMatchObject({ name: "withdrawAvailable", args: { amount: "1" }, keys: b58(authority, merchant, vault, proceeds, TOKEN_PROGRAM_ID) });
  });

  it("buildAttestPrice derives policy from product.merchant and point from point_count", async () => {
    const evidence = new Uint8Array(32).fill(7);
    const r = await check(buildAttestPrice({ program, agent, product, observed: 17_000_000, evidence }), agent);
    expect(r).toMatchObject({ name: "attestPrice", args: { observed: "17000000", evidence: Array(32).fill(7) } });
    expect(r.keys).toEqual(
      b58(
        agent,
        merchant,
        product,
        agentPolicyPda(merchant, agent, pid)[0],
        pricePointPda(product, POINT_COUNT, pid)[0],
        SystemProgram.programId,
        agentBudgetPda(agentPolicyPda(merchant, agent, pid)[0], pid)[0],
      ),
    );
  });

  it("buildAttestPrice rejects evidence that is not 32 bytes", async () => {
    await expect(buildAttestPrice({ program, agent, product, observed: 1, evidence: new Uint8Array(31) })).rejects.toThrow(/32 bytes/);
  });

  it("buildUpdateAgent", async () => {
    const r = await check(buildUpdateAgent({ program, authority, merchant, agent, maxDropBps: 1500, cooldownSecs: 60, active: false }), authority);
    expect(r).toMatchObject({
      name: "updateAgent",
      args: { maxDropBps: 1500, cooldownSecs: "60", active: false },
      keys: b58(authority, merchant, agentPolicyPda(merchant, agent, pid)[0]),
    });
  });

  it("buildGrantSession derives the session PDA from merchant + key", async () => {
    const hot = key();
    const r = await check(
      buildGrantSession({ program, authority, merchant, sessionKey: hot, maxCutBps: 2000, minPrice: 10_000_000, expiresAt: 1_900_000_000, cooldownSecs: 300, maxUses: 5 }),
      authority,
    );
    expect(r).toMatchObject({
      name: "grantSession",
      args: { sessionKey: hot.toBase58(), maxCutBps: 2000, minPrice: "10000000", expiresAt: "1900000000", cooldownSecs: "300", maxUses: 5 },
      keys: b58(authority, merchant, sessionPda(merchant, hot, pid)[0], SystemProgram.programId),
    });
  });

  it("buildRevokeSession", async () => {
    const hot = key();
    const r = await check(buildRevokeSession({ program, authority, merchant, sessionKey: hot }), authority);
    expect(r).toMatchObject({ name: "revokeSession", keys: b58(authority, merchant, sessionPda(merchant, hot, pid)[0]) });
  });

  it("buildSetPriceSession is paid by the session key and creates the point at point_count", async () => {
    const hot = key();
    const r = await check(buildSetPriceSession({ program, sessionKey: hot, product, newPrice: 17_000_000 }), hot);
    expect(r).toMatchObject({ name: "setPriceSession", args: { newPrice: "17000000" } });
    expect(r.keys).toEqual(
      b58(hot, merchant, sessionPda(merchant, hot, pid)[0], product, pricePointPda(product, POINT_COUNT, pid)[0], SystemProgram.programId),
    );
  });

  it("buildSetAgentBudget derives the budget PDA from the policy", async () => {
    const r = await check(
      buildSetAgentBudget({ program, authority, merchant, agent, maxReserved: 50_000_000, maxAttestsPerDay: 24 }),
      authority,
    );
    const [policy] = agentPolicyPda(merchant, agent, pid);
    expect(r).toMatchObject({
      name: "setAgentBudget",
      args: { maxReserved: "50000000", maxAttestsPerDay: 24 },
      keys: b58(authority, merchant, policy, agentBudgetPda(policy, pid)[0], SystemProgram.programId),
    });
  });

  it("randomNonce is a u64 and varies", () => {
    const a = randomNonce();
    expect(typeof a).toBe("bigint");
    expect(a >= BigInt(0) && a < BigInt(2) ** BigInt(64)).toBe(true);
    expect(randomNonce()).not.toBe(a);
  });
});
