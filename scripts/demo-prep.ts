// Creates the two pre-recording receipts: buyer 1's 60 s receipt (expires on camera, D9)
// and buyer 2's Claim Keeper receipt. Sends strictly in sequence; never writes a file.
// Run: pnpm demo:prep --cluster localnet|devnet
import fs from "node:fs";
import path from "node:path";
import { Connection, Keypair, PublicKey, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { getReadonlyProgram } from "../web/lib/program";
import { fetchMerchant, fetchProduct, fetchVaultAmount, toReceiptLike } from "../web/lib/accounts";
import { buildBuy, buildSetTerms, randomNonce } from "../web/lib/tx";
import { maxRebate } from "../web/lib/rebate";
import { merchantPda, productPda, receiptPda } from "../web/lib/pda";

const ROOT = path.resolve(__dirname, "..");
const SKU = "CAMKIT-01";
const CAP_BPS = 2000;
const DEMO_PRICE = BigInt(20_000_000);
const KEEPER_MIN_SECS = 480; // buyer 2's receipt must outlive the ~8 min until the keeper scene ends

function parseCluster(argv: string[]): "localnet" | "devnet" {
  const args = argv.filter((a) => a !== "--");
  const i = args.findIndex((a) => a === "--cluster" || a.startsWith("--cluster="));
  const v = i < 0 ? undefined : args[i].includes("=") ? args[i].split("=")[1] : args[i + 1];
  if (v === "localnet" || v === "devnet") return v;
  console.error(`usage: pnpm demo:prep --cluster localnet|devnet (got ${v ?? "none"})`);
  process.exit(1);
}

function fail(msg: string): never {
  console.error(`error: ${msg}`);
  process.exit(1);
}

function loadKey(cluster: string, name: string): Keypair {
  const file = path.join(ROOT, ".keys", `${name}.json`);
  if (!fs.existsSync(file)) fail(`.keys/${name}.json missing: run pnpm run setup --cluster ${cluster} first`);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
}

const hms = (ts: bigint) => new Date(Number(ts) * 1000).toLocaleTimeString("en-GB", { hour12: false });
const nowSecs = () => BigInt(Math.floor(Date.now() / 1000));

async function main() {
  const cluster = parseCluster(process.argv.slice(2));
  const url = cluster === "localnet" ? (process.env.LOCALNET_RPC_URL ?? "http://127.0.0.1:8899") : (process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com");
  const exTx = (sig: string) =>
    `https://explorer.solana.com/tx/${sig}?${cluster === "localnet" ? `cluster=custom&customUrl=${encodeURIComponent(process.env.LOCALNET_RPC_URL ?? "http://127.0.0.1:8899")}` : "cluster=devnet"}`;
  const connection = new Connection(url, "confirmed");
  const program = getReadonlyProgram(connection);
  const id = program.programId;

  const merchantKp = loadKey(cluster, "merchant");
  const buyer1 = loadKey(cluster, "buyer1");
  const buyer2 = loadKey(cluster, "buyer2");
  const keeper = loadKey(cluster, "claim-keeper").publicKey; // public key only; the secret is never used here
  const [merchant] = merchantPda(merchantKp.publicKey, id);
  const [product] = productPda(merchant, SKU, id);

  // Preflight: read-only.
  const m = await fetchMerchant(program, merchant);
  const prod = await fetchProduct(program, product);
  if (!m || !prod) fail(`merchant or ${SKU} missing on ${cluster}: run pnpm run setup --cluster ${cluster} first`);
  const price = BigInt(prod.price.toString());
  console.log(`${SKU} ${product.toBase58()}: price ${price}, point_count ${prod.pointCount}, window_secs ${prod.windowSecs}`);
  if (prod.pointCount.toString() !== "1" || price !== DEMO_PRICE)
    console.warn(`warn: the on-camera cut will be point ${prod.pointCount}, not 1`);
  // All three receipts (2 prep + the on-camera buy at 0:15) are bought at CAP_BPS, which this script sets.
  const need = BigInt(3) * maxRebate(price, CAP_BPS);
  const available = (await fetchVaultAmount(program, merchant)) - BigInt(m.reserved.toString());
  if (available < need) fail(`vault available ${available} < ${need} (3 × max rebate): fund the vault`);

  const send = (tx: Transaction, signer: Keypair) =>
    sendAndConfirmTransaction(connection, tx, [signer], { commitment: "confirmed" });
  const setTerms = async (windowSecs: number) =>
    send(await buildSetTerms({ program, authority: merchantKp.publicKey, product, capBps: CAP_BPS, windowSecs, active: true }), merchantKp);

  // Buyer 1: 60 s receipt. The restore must run even if the buy throws (D9).
  const nonce1 = randomNonce();
  const sigs1: [string, string][] = [];
  try {
    sigs1.push(["set_terms(2000, 60, true)", await setTerms(60)]);
    sigs1.push(["buy buyer1", await send(await buildBuy({ program, buyer: buyer1.publicKey, product, nonce: nonce1, claimDelegate: null }), buyer1)]);
  } finally {
    try {
      sigs1.push(["set_terms(2000, 600, true)", await setTerms(600)]);
    } catch (e) {
      console.error("error: restore set_terms(2000, 600, true) failed; the product window may still be 60 s. Rerun this script.");
      throw e;
    }
  }

  // Buyer 2: keeper receipt with a full window.
  const prod2 = await fetchProduct(program, product);
  if (!prod2 || prod2.windowSecs.toNumber() < KEEPER_MIN_SECS)
    fail(`product window_secs ${prod2?.windowSecs} < ${KEEPER_MIN_SECS}; not buying buyer 2's receipt`);
  const nonce2 = randomNonce();
  const sigs2: [string, string][] = [
    ["buy buyer2", await send(await buildBuy({ program, buyer: buyer2.publicKey, product, nonce: nonce2, claimDelegate: keeper }), buyer2)],
  ];

  // Read both receipts back and check them.
  const [r1Pk] = receiptPda(product, buyer1.publicKey, nonce1, id);
  const [r2Pk] = receiptPda(product, buyer2.publicKey, nonce2, id);
  const r1 = toReceiptLike(await program.account.receipt.fetch(r1Pk, "confirmed"));
  const r2 = toReceiptLike(await program.account.receipt.fetch(r2Pk, "confirmed"));
  if (r1.deadlineTs - r1.purchaseTs !== BigInt(60) || r1.claimDelegate !== null)
    fail(`buyer 1 receipt ${r1Pk}: window ${r1.deadlineTs - r1.purchaseTs} s, delegate ${r1.claimDelegate}; expected 60 s, none`);
  if (r2.deadlineTs - r2.purchaseTs !== BigInt(600) || r2.claimDelegate !== keeper.toBase58())
    fail(`buyer 2 receipt ${r2Pk}: window ${r2.deadlineTs - r2.purchaseTs} s, delegate ${r2.claimDelegate}; expected 600 s, ${keeper}`);
  const left2 = r2.deadlineTs - nowSecs();
  if (left2 < BigInt(KEEPER_MIN_SECS)) fail(`buyer 2 receipt ${r2Pk} has only ${left2} s left (< ${KEEPER_MIN_SECS})`);

  const grace = BigInt(m.claimGraceSecs.toString());
  const show = (label: string, pk: PublicKey, r: typeof r1, sigs: [string, string][]) => {
    console.log(`\n${label}`);
    console.log(`  receipt        ${pk.toBase58()}`);
    console.log(`  claim page     /claim/${pk.toBase58()}`);
    console.log(`  window         ${r.deadlineTs - r.purchaseTs} s, delegate ${r.claimDelegate ?? "none"}`);
    console.log(`  deadline       ${hms(r.deadlineTs)} (${r.deadlineTs - nowSecs()} s left)`);
    for (const [what, sig] of sigs) console.log(`  ${what.padEnd(26)} ${exTx(sig)}`);
  };
  show("buyer 1 (60 s, expires on camera)", r1Pk, r1, sigs1);
  console.log(`  expire possible from ${hms(r1.deadlineTs + grace)} (deadline + ${grace} s grace)`);
  show("buyer 2 (Claim Keeper opted in)", r2Pk, r2, sigs2);

  const fin = await fetchProduct(program, product);
  console.log(`\n${SKU} terms now: price ${fin?.price}, cap_bps ${fin?.capBps}, window_secs ${fin?.windowSecs}, point_count ${fin?.pointCount}, active ${fin?.active}`);
  console.log(`start recording within ~7 minutes (buyer 2's window closes at ${hms(r2.deadlineTs)}); keep the keeper paused until 1:35`);
}

main().catch((e) => {
  console.error(e); // SendTransactionError prints its program logs too
  process.exit(1);
});
