// Default: records the refused second claim as a real failed tx on-chain (D13).
// --links: sends nothing, prints the submission-packet explorer links (hard rule 12). Never writes a file.
// Run: pnpm demo:evidence --cluster localnet|devnet [--receipt <address>] [--links] [--limit <n>]
import fs from "node:fs";
import path from "node:path";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { getReadonlyProgram } from "../web/lib/program";
import { fetchReceiptsByBuyer, toReceiptLike } from "../web/lib/accounts";
import { getTransactionsInOrder, parseEvents } from "../web/lib/events";
import { buildClaim } from "../web/lib/tx";
import { merchantPda, pricePointPda } from "../web/lib/pda";

const ROOT = path.resolve(__dirname, "..");
const NOT_OPEN = /Error Code: NotOpen\b/;

const ARGS = process.argv.slice(2).filter((a) => a !== "--");
function fail(msg: string): never {
  console.error(`error: ${msg}`);
  process.exit(1);
}

/** Value of `--name v` or `--name=v`; undefined when absent, exit 1 when present without a value. */
function flag(name: string): string | undefined {
  const i = ARGS.findIndex((a) => a === name || a.startsWith(`${name}=`));
  if (i < 0) return undefined;
  const v = ARGS[i].includes("=") ? ARGS[i].split("=")[1] : ARGS[i + 1];
  return v || fail(`${name} needs a value`);
}

function parseCluster(): "localnet" | "devnet" {
  const v = flag("--cluster");
  if (v === "localnet" || v === "devnet") return v;
  fail(`usage: pnpm demo:evidence --cluster localnet|devnet [--receipt <address>] [--links] [--limit <n>] (got ${v ?? "none"})`);
}

function loadKey(cluster: string, name: string): Keypair {
  const file = path.join(ROOT, ".keys", `${name}.json`);
  if (!fs.existsSync(file)) fail(`.keys/${name}.json missing: run pnpm run setup --cluster ${cluster} first`);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
}

async function main() {
  const cluster = parseCluster();
  const url = cluster === "localnet" ? (process.env.LOCALNET_RPC_URL ?? "http://127.0.0.1:8899") : (process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com");
  const exTx = (sig: string) =>
    `https://explorer.solana.com/tx/${sig}?${cluster === "localnet" ? `cluster=custom&customUrl=${encodeURIComponent(process.env.LOCALNET_RPC_URL ?? "http://127.0.0.1:8899")}` : "cluster=devnet"}`;
  const connection = new Connection(url, "confirmed");
  const program = getReadonlyProgram(connection);
  const id = program.programId;

  const merchantKp = loadKey(cluster, "merchant");
  const buyer1 = loadKey(cluster, "buyer1");
  const buyer2 = loadKey(cluster, "buyer2");
  const [merchant] = merchantPda(merchantKp.publicKey, id);

  if (ARGS.includes("--links")) {
    const limitArg = flag("--limit") ?? "100";
    const limit = Number(limitArg);
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) fail(`--limit must be an integer 1..1000 (got ${limitArg})`);
    const sigs = await connection.getSignaturesForAddress(merchant, { limit }, "confirmed");
    // In signature order: a raw getTransactions batch can come back reordered, which paired steps with wrong signatures.
    const txs = sigs.length ? await getTransactionsInOrder(connection, sigs.map((s) => s.signature)) : [];
    type Ev = ReturnType<typeof parseEvents>;
    const has = (ev: Ev, name: string, field?: string, value?: number) =>
      ev.some((e) => e.name === name && (field === undefined || e.data[field]?.toString() === String(value)));
    // Every item but the failed claim matches successful txs only.
    const items: [string, (ok: boolean, logs: string[], ev: Ev) => boolean][] = [
      ["fund", (ok, logs) => ok && logs.some((l) => l.includes("Instruction: FundVault"))],
      ["buy", (ok, _, ev) => ok && has(ev, "ReceiptIssued")],
      ["set_price 16", (ok, _, ev) => ok && has(ev, "PriceSet", "newPrice", 16_000_000)],
      ["set_price 20", (ok, _, ev) => ok && has(ev, "PriceSet", "newPrice", 20_000_000)],
      ["claim 4", (ok, _, ev) => ok && has(ev, "RebateClaimed", "payout", 4_000_000)],
      ["failed second claim", (ok, logs) => !ok && logs.some((l) => NOT_OPEN.test(l))],
      ["expire", (ok, _, ev) => ok && has(ev, "ReceiptExpired")],
    ];
    const found = new Map<string, string>();
    // getSignaturesForAddress is newest first, so the first match is the most recent.
    txs.forEach((tx, i) => {
      if (!tx?.meta) return;
      const ok = tx.meta.err === null;
      const logs = tx.meta.logMessages ?? [];
      const ev = ok ? parseEvents(program, logs) : [];
      for (const [item, match] of items) if (!found.has(item) && match(ok, logs, ev)) found.set(item, sigs[i].signature);
    });
    console.log(`Explorer links (${cluster}, last ${sigs.length} merchant tx):\n`);
    for (const [item] of items) console.log(`- ${item}: ${found.has(item) ? exTx(found.get(item)!) : "missing"}`);
    return;
  }

  // Default mode: pick the receipt, refuse unless the claim can only fail with NotOpen.
  const receiptArg = flag("--receipt");
  let receipt: PublicKey;
  if (receiptArg !== undefined) {
    try {
      receipt = new PublicKey(receiptArg);
    } catch {
      fail(`--receipt ${receiptArg} is not a valid address`);
    }
  } else {
    const settled = (await fetchReceiptsByBuyer(program, buyer1.publicKey))
      .filter((r) => toReceiptLike(r.account).status === "settled")
      .sort((a, b) => b.account.purchaseTs.cmp(a.account.purchaseTs));
    if (!settled.length) fail("buyer1 has no settled receipt: claim one first, or pass --receipt <address>");
    receipt = settled[0].publicKey;
  }
  const account = await program.account.receipt.fetchNullable(receipt, "confirmed");
  if (!account) fail(`receipt ${receipt} not found on ${cluster}`);
  const r = toReceiptLike(account);
  // A claim on an Open receipt could really pay out.
  if (r.status !== "settled") fail(`receipt ${receipt} is ${r.status}, not settled; nothing sent`);
  // Signing as anyone but the buyer records Unauthorized instead of NotOpen (D4).
  const signer = [buyer1, buyer2].find((kp) => kp.publicKey.equals(account.buyer));
  if (!signer) fail(`receipt ${receipt} buyer ${account.buyer} is neither buyer1 nor buyer2; nothing sent`);
  // A missing point records AccountNotInitialized (3012) instead of NotOpen.
  const [point1] = pricePointPda(account.product, 1, id);
  if (!(await connection.getAccountInfo(point1, "confirmed"))) fail(`price point #1 ${point1} does not exist; nothing sent`);

  const tx = await buildClaim({ program, signer: signer.publicKey, receipt, pointIndex: 1 });
  tx.sign(signer);
  // skipPreflight so the RPC forwards it and the failure lands on-chain (D13).
  const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  await connection.confirmTransaction(
    { signature, blockhash: tx.recentBlockhash!, lastValidBlockHeight: tx.lastValidBlockHeight! },
    "confirmed",
  );
  let sent = null;
  for (let i = 0; i < 10 && !sent; i++) {
    sent = await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    if (!sent) await new Promise((res) => setTimeout(res, 1000)); // RPC can lag right after confirmation
  }
  const logs = sent?.meta?.logMessages ?? [];
  const line = logs.find((l) => NOT_OPEN.test(l));
  if (sent?.meta?.err && line) {
    console.log(`signature ${signature}\nexplorer  ${exTx(signature)}\nlog       ${line}`);
    return;
  }
  console.error(`error: ${signature} ${!sent ? "not found" : sent.meta?.err ? "failed with another error" : "succeeded"}; logs:`);
  for (const l of logs) console.error(`  ${l}`);
  process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
