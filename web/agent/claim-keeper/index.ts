// Claim Keeper: deterministic buyer-side keeper, no LLM. Claims rebates on receipts that name it as claim_delegate.
// Long-running: `pnpm --filter web keeper [--paused]` on an always-on machine (Vercel serverless cannot hold a websocket).
// One-shot: `pnpm --filter web keeper --once` runs one full sweep, prints a JSON summary and exits (scheduled runs).
// The program pays only receipt.buyer's ATA (buildClaim derives it); this key only pays fees.
import bs58 from "bs58";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, sendAndConfirmTransaction } from "@solana/web3.js";
import { fetchDelegatedReceipts, fetchMerchant, fetchPricePoints, toPointLike, toReceiptLike } from "../../lib/accounts";
import { parseEvents } from "../../lib/events";
import { formatTusdc } from "../../lib/format";
import { getReadonlyProgram } from "../../lib/program";
import type { ReceiptLike } from "../../lib/rebate";
import { buildClaim } from "../../lib/tx";
import { explainClaims, finalSweepAt, type ClaimPlan, type DelegatedReceipt, type SkippedReceipt } from "./select";
import { serverRpcUrl } from "../../lib/rpc";

const SWEEP_MS = 60_000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1; // larger setTimeout delays fire at once; a later sweep schedules those

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const env = (name: string): string => process.env[name] || fail(`${name} is not set`);

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
  // Imported after loadEnvFile: explorer.ts reads NEXT_PUBLIC_RPC_URL at module load.
  const { txUrl } = await import("../../lib/explorer");

  const keeper = Keypair.fromSecretKey(bs58.decode(env("CLAIM_KEEPER_KEYPAIR")));
  const keeperKey = keeper.publicKey.toBase58();
  const expected = env("NEXT_PUBLIC_KEEPER_PUBKEY");
  // Checkout writes NEXT_PUBLIC_KEEPER_PUBKEY into claim_delegate; any other key would silently find nothing.
  if (keeperKey !== expected) fail(`CLAIM_KEEPER_KEYPAIR is ${keeperKey} but NEXT_PUBLIC_KEEPER_PUBKEY is ${expected}`);

  // 'confirmed' everywhere: onLogs fires at confirmed, and a finalized read may not see the new PricePoint yet.
  const connection = new Connection(serverRpcUrl(), "confirmed");
  const program = getReadonlyProgram(connection);
  const merchant = new PublicKey(env("NEXT_PUBLIC_MERCHANT"));
  const m = await fetchMerchant(program, merchant);
  if (!m) fail(`Merchant ${merchant.toBase58()} not found`);
  const graceSecs = BigInt(m.claimGraceSecs.toString());

  const lamports = await connection.getBalance(keeper.publicKey, "confirmed");
  if (lamports < 0.01 * LAMPORTS_PER_SOL) console.warn(`warning: keeper has ${lamports / LAMPORTS_PER_SOL} SOL (< 0.01) for fees`);

  let paused = process.argv.includes("--paused") || process.env.KEEPER_PAUSED === "1";
  const inFlight = new Set<string>(); // receipts with a claim being sent: a log event and a sweep never double-send
  const scheduled = new Set<string>(); // receipts with a final-sweep timer
  const sweeping = new Set<string>(); // products being swept: one sweep per product at a time
  const again = new Set<string>(); // products asked for mid-sweep: one rerun catches points the running sweep read too early
  let fullSweeping = false;
  const once = process.argv.includes("--once");
  // Filled only in --once mode; sweep errors are reported here and still exit 0 (non-zero is for config errors).
  const report = !once ? null : {
    checked: 0,
    claimed: [] as { receipt: string; buyer: string; tusdc: string; pointIndex: string; signature: string }[],
    skipped: [] as SkippedReceipt[],
    errors: [] as string[],
  };
  const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

  async function claim(p: ClaimPlan) {
    const what = `${formatTusdc(p.amount)} tUSDC for buyer ${p.buyer} receipt ${p.receipt} point #${p.pointIndex}`;
    if (paused) {
      report?.skipped.push({ receipt: p.receipt, buyer: p.buyer, reason: "paused" });
      return console.log(`[paused] would claim ${what}`);
    }
    if (inFlight.has(p.receipt)) return;
    inFlight.add(p.receipt);
    try {
      const tx = await buildClaim({ program, signer: keeper.publicKey, receipt: new PublicKey(p.receipt), pointIndex: p.pointIndex });
      const sig = await sendAndConfirmTransaction(connection, tx, [keeper], { commitment: "confirmed" });
      console.log(`claimed ${what} sig ${sig} ${txUrl(sig)}`);
      report?.claimed.push({ receipt: p.receipt, buyer: p.buyer, tusdc: formatTusdc(p.amount), pointIndex: p.pointIndex.toString(), signature: sig });
    } catch (e) {
      console.error(`claim failed: ${what}:`, e);
      report?.skipped.push({ receipt: p.receipt, buyer: p.buyer, reason: `claim failed: ${errMsg(e)}` });
    } finally {
      inFlight.delete(p.receipt);
    }
  }

  function scheduleFinalSweep(receipt: string, r: ReceiptLike, product: PublicKey) {
    if (scheduled.has(receipt)) return;
    const ms = Number(finalSweepAt(r, graceSecs)) * 1000 - Date.now();
    if (ms <= 0 || ms > MAX_TIMEOUT_MS) return;
    scheduled.add(receipt);
    setTimeout(() => {
      scheduled.delete(receipt);
      console.log(`final sweep for receipt ${receipt}`);
      void sweep([product]);
    }, ms);
  }

  async function sweepProduct(product: PublicKey) {
    const [receipts, points] = await Promise.all([
      fetchDelegatedReceipts(program, keeper.publicKey, product),
      fetchPricePoints(program, product),
    ]);
    // Only our merchant's receipts: graceSecs is that merchant's, and foreign receipts would spend our fee SOL.
    const delegated: DelegatedReceipt[] = receipts.filter((r) => r.account.merchant.equals(merchant)).map((r) => ({
      pubkey: r.publicKey.toBase58(),
      product: product.toBase58(),
      buyer: r.account.buyer.toBase58(),
      receipt: toReceiptLike(r.account),
    }));
    // --once exits after this sweep, so no final-sweep timers; the next scheduled run covers them.
    if (!once) for (const d of delegated) if (d.receipt.status === "open") scheduleFinalSweep(d.pubkey, d.receipt, product);
    const { plans, skipped } = explainClaims({
      receipts: delegated,
      pointsByProduct: new Map([[product.toBase58(), points.map((p) => toPointLike(p.account))]]),
      keeper: keeperKey,
      now: BigInt(Math.floor(Date.now() / 1000)),
      graceSecs,
    });
    if (report) report.checked += delegated.length;
    report?.skipped.push(...skipped);
    for (const plan of plans) await claim(plan);
  }

  async function sweep(products: PublicKey[]) {
    for (const product of products) {
      const key = product.toBase58();
      if (sweeping.has(key)) {
        again.add(key);
        continue;
      }
      sweeping.add(key);
      try {
        do {
          again.delete(key);
          try {
            await sweepProduct(product);
          } catch (e) {
            console.error(`sweep of product ${key} failed:`, e);
            report?.errors.push(`product ${key}: ${errMsg(e)}`);
          }
        } while (again.has(key));
      } finally {
        sweeping.delete(key);
      }
    }
  }

  async function fullSweep() {
    fullSweeping = true;
    try {
      const products = await program.account.product.all([{ memcmp: { offset: 8, bytes: merchant.toBase58() } }]);
      await sweep(products.map((p) => p.publicKey));
    } catch (e) {
      console.error("full sweep failed:", e);
      report?.errors.push(`full sweep: ${errMsg(e)}`);
    } finally {
      fullSweeping = false;
    }
  }

  if (report) {
    await fullSweep();
    console.log(JSON.stringify({ keeper: keeperKey, merchant: merchant.toBase58(), paused, ...report }));
    process.exit(0);
  }

  connection.onLogs(
    program.programId,
    (logs) => {
      if (logs.err) return;
      try {
        for (const ev of parseEvents(program, logs.logs)) {
          // Anyone can create a merchant: ignore other merchants' events so they cannot drive our RPC calls and fees.
          if (!/^price(set|attested)$/i.test(ev.name) || !(ev.data.merchant as PublicKey).equals(merchant)) continue;
          void sweep([ev.data.product as PublicKey]);
        }
      } catch (e) {
        console.error("log parse failed:", e);
      }
    },
    "confirmed",
  );
  // A slow claim can outlast the 60 s tick; skip the tick, the running sweep covers it. Resume (Enter) never skips.
  setInterval(() => void (fullSweeping || fullSweep()), SWEEP_MS);

  if (paused) {
    console.log("[paused] sending nothing; press Enter to resume");
    process.stdin.once("data", () => {
      paused = false;
      console.log("resumed");
      void fullSweep();
    });
  } else {
    await fullSweep();
  }
  console.log(`Claim Keeper ${keeperKey} watching merchant ${merchant.toBase58()} (deterministic, no LLM)`);
}

main().catch((e) => fail(`Claim Keeper failed to start: ${e instanceof Error ? e.message : String(e)}`));
