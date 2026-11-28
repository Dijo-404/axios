// Idempotent bootstrap: empty cluster -> demo state, then merges web/.env.local.
// Run: pnpm run setup --cluster localnet|devnet   (`pnpm setup` is a pnpm built-in, not this)
import fs from "node:fs";
import path from "node:path";
import { AnchorProvider, BN, Program, Wallet } from "@anchor-lang/core";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMint2Instruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  getMinimumBalanceForRentExemptMint,
  unpackAccount,
  unpackMint,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";
import type { Axios } from "../web/lib/idl/axios";
import { agentPolicyPda, merchantPda, pricePointPda, productPda, skuBytes, vaultPda } from "../web/lib/pda";

const ROOT = path.resolve(__dirname, "..");
// LOCALNET_RPC_URL lets a validator run on a non-default port (parallel worktrees).
const RPC = { localnet: process.env.LOCALNET_RPC_URL ?? "http://127.0.0.1:8899", devnet: "https://api.devnet.solana.com" } as const;
const SKU = "CAMKIT-01";
const PRICE = 20_000_000;
const CAP_BPS = 2000;
const WINDOW_SECS = 600;
const GRACE_SECS = 30;
const VAULT_TARGET = BigInt(200_000_000);
const BUYER_TUSDC = BigInt(1_000_000_000);
const SOL = (n: number) => Math.round(n * LAMPORTS_PER_SOL);

function parseCluster(argv: string[]): keyof typeof RPC {
  const args = argv.filter((a) => a !== "--");
  const i = args.findIndex((a) => a === "--cluster" || a.startsWith("--cluster="));
  const v = i < 0 ? undefined : args[i].includes("=") ? args[i].split("=")[1] : args[i + 1];
  if (v === "localnet" || v === "devnet") return v;
  console.error(`usage: pnpm run setup --cluster localnet|devnet (got ${v ?? "none"})`);
  process.exit(1);
}

function loadOrCreateKey(name: string): Keypair {
  const file = path.join(ROOT, ".keys", `${name}.json`);
  if (fs.existsSync(file)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const kp = Keypair.generate();
  fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600, flag: "wx" });
  console.log(`key   ${name}: created ${kp.publicKey.toBase58()}`);
  return kp;
}

/** Rewrites only `updates` keys; every other line stays byte-for-byte. */
function mergeEnv(text: string, updates: Record<string, string>): string {
  const left = new Map(Object.entries(updates));
  const lines = text.split("\n").map((line) => {
    const key = /^([A-Z0-9_]+)=/.exec(line)?.[1];
    if (!key || !left.has(key)) return line;
    const v = left.get(key)!;
    left.delete(key);
    return `${key}=${v}`;
  });
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  for (const [k, v] of left) lines.push(`${k}=${v}`);
  return lines.join("\n") + "\n";
}

async function main() {
  const cluster = parseCluster(process.argv.slice(2));
  // Same query as web/lib/explorer.ts: localnet links point the explorer at the local RPC.
  const q = cluster === "localnet" ? `cluster=custom&customUrl=${encodeURIComponent(RPC.localnet)}` : "cluster=devnet";
  const ex = (kind: "address" | "tx", id: PublicKey | string) => `https://explorer.solana.com/${kind}/${id.toString()}?${q}`;
  const idl = JSON.parse(fs.readFileSync(path.join(ROOT, "web/lib/idl/axios.json"), "utf8")) as Axios;
  // pda.ts reads this lazily; it must be set before the first PDA helper call (D23).
  process.env.NEXT_PUBLIC_PROGRAM_ID = idl.address;
  const programId = new PublicKey(idl.address);

  const keys = Object.fromEntries(
    ["deployer", "merchant", "buyer1", "buyer2", "market-watch", "claim-keeper", "tusdc-mint-authority", "tusdc-mint"].map(
      (n) => [n, loadOrCreateKey(n)],
    ),
  ) as Record<string, Keypair>;
  const deployer = keys.deployer;
  const merchant = keys.merchant;
  const mintAuthority = keys["tusdc-mint-authority"];
  const mint = keys["tusdc-mint"].publicKey;

  const conn = new Connection(RPC[cluster], "confirmed");
  const provider = new AnchorProvider(conn, new Wallet(deployer), { commitment: "confirmed" });
  const program = new Program<Axios>(idl, provider);
  const sigs: string[] = [];
  const sent = (step: string, sig: string) => (sigs.push(sig), console.log(`${step}: sent ${sig}`));
  const skip = (step: string) => console.log(`${step}: skip`);
  const send = (ixs: TransactionInstruction[], signers: Keypair[]) =>
    sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [deployer, ...signers], { commitment: "confirmed" });
  const tokenBal = async (ata: PublicKey) => {
    const info = await conn.getAccountInfo(ata);
    return info ? unpackAccount(ata, info).amount : null;
  };

  // Deployer SOL (D20: devnet is funded by hand, never by airdrop).
  const solTargets: [string, number][] = [
    ["buyer1", 0.1],
    ["buyer2", 0.1],
    ["market-watch", 0.1],
    ["claim-keeper", 0.5],
    ["merchant", 0.2], // init payer for every program account (Gotchas: undecided, default 0.2)
  ];
  const balances = await Promise.all(solTargets.map(([n]) => conn.getBalance(keys[n].publicKey)));
  const owed = solTargets.map(([, t], i) => (balances[i] < SOL(t) / 2 ? SOL(t) - balances[i] : 0));
  const need = owed.reduce((a, b) => a + b, 0) + SOL(0.05);
  let deployerBal = await conn.getBalance(deployer.publicKey);
  if (cluster === "localnet" && deployerBal < SOL(10)) {
    const sig = await conn.requestAirdrop(deployer.publicKey, SOL(100));
    await conn.confirmTransaction({ signature: sig, ...(await conn.getLatestBlockhash()) }, "confirmed");
    sent("airdrop deployer 100 SOL", sig);
    deployerBal = await conn.getBalance(deployer.publicKey);
  } else skip("airdrop deployer");
  if (deployerBal < need) {
    console.error(`fund .keys/deployer.json with devnet SOL: ${deployer.publicKey.toBase58()} has ${deployerBal / LAMPORTS_PER_SOL}, needs ${need / LAMPORTS_PER_SOL}`);
    process.exit(1);
  }

  for (const [i, [name, target]] of solTargets.entries()) {
    const step = `sol ${name} ${target}`;
    if (!owed[i]) skip(step);
    else sent(step, await send([SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: keys[name].publicKey, lamports: owed[i] })], []));
  }

  // tUSDC mint: classic SPL Token, 6 decimals, no freeze authority.
  const mintInfo = await conn.getAccountInfo(mint);
  if (!mintInfo) {
    // Same as createMint(conn, deployer, mintAuthority, null, 6, mintKeypair), but keeps the signature.
    const lamports = await getMinimumBalanceForRentExemptMint(conn);
    sent("mint tUSDC", await send([
      SystemProgram.createAccount({ fromPubkey: deployer.publicKey, newAccountPubkey: mint, space: MINT_SIZE, lamports, programId: TOKEN_PROGRAM_ID }),
      createInitializeMint2Instruction(mint, 6, mintAuthority.publicKey, null, TOKEN_PROGRAM_ID),
    ], [keys["tusdc-mint"]]));
  } else {
    if (!mintInfo.owner.equals(TOKEN_PROGRAM_ID)) throw new Error(`mint ${mint} owner is ${mintInfo.owner}, expected classic SPL Token`);
    const m = unpackMint(mint, mintInfo);
    if (m.decimals !== 6 || m.freezeAuthority !== null || !m.mintAuthority?.equals(mintAuthority.publicKey))
      throw new Error(`mint ${mint} has decimals ${m.decimals}, freeze ${m.freezeAuthority}, authority ${m.mintAuthority}; expected 6, null, ${mintAuthority.publicKey}`);
    skip("mint tUSDC");
  }

  // Buyer ATAs topped up to 1,000 tUSDC.
  for (const name of ["buyer1", "buyer2"]) {
    const owner = keys[name].publicKey;
    const ata = getAssociatedTokenAddressSync(mint, owner);
    const bal = await tokenBal(ata);
    const ixs: TransactionInstruction[] = [];
    if (bal === null) ixs.push(createAssociatedTokenAccountIdempotentInstruction(deployer.publicKey, ata, owner, mint));
    if ((bal ?? BigInt(0)) < BUYER_TUSDC)
      ixs.push(createMintToInstruction(mint, ata, mintAuthority.publicKey, BUYER_TUSDC - (bal ?? BigInt(0))));
    if (ixs.length) sent(`tusdc ${name} 1000`, await send(ixs, [mintAuthority]));
    else skip(`tusdc ${name} 1000`);
  }

  // Merchant (D7: the PDA, not the wallet).
  const [merchantPk] = merchantPda(merchant.publicKey);
  const [vault] = vaultPda(merchantPk);
  const merchantAta = getAssociatedTokenAddressSync(mint, merchant.publicKey);
  const existing = await program.account.merchant.fetchNullable(merchantPk);
  if (!existing) {
    sent("initialize_merchant", await program.methods
      .initializeMerchant(new BN(GRACE_SECS))
      .accountsStrict({
        authority: merchant.publicKey,
        mint,
        merchant: merchantPk,
        vault,
        proceeds: merchantAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([merchant])
      .rpc());
  } else {
    if (!existing.mint.equals(mint)) throw new Error(`merchant ${merchantPk} uses mint ${existing.mint}, expected ${mint}`);
    skip("initialize_merchant");
  }

  // Vault to 200 tUSDC. Mint only the shortfall: the merchant ATA is also `proceeds`.
  const vaultNeed = VAULT_TARGET - ((await tokenBal(vault)) ?? BigInt(0));
  if (vaultNeed > 0) {
    const short = vaultNeed - ((await tokenBal(merchantAta)) ?? BigInt(0));
    sent("fund_vault 200", await program.methods
      .fundVault(new BN(vaultNeed.toString()))
      .accountsStrict({ funder: merchant.publicKey, merchant: merchantPk, vault, funderAta: merchantAta, tokenProgram: TOKEN_PROGRAM_ID })
      .preInstructions(short > 0 ? [createMintToInstruction(mint, merchantAta, mintAuthority.publicKey, short)] : [])
      .signers(short > 0 ? [merchant, mintAuthority] : [merchant]) // web3.js rejects unneeded signers
      .rpc());
  } else skip("fund_vault 200");

  // CAMKIT-01. D9: never set_price/set_terms/buy here; the demo needs exact point indices.
  const [product] = productPda(merchantPk, SKU);
  const [point0] = pricePointPda(product, 0);
  const prod = await program.account.product.fetchNullable(product);
  if (!prod) {
    sent("list_product CAMKIT-01", await program.methods
      .listProduct(skuBytes(SKU), new BN(PRICE), CAP_BPS, new BN(WINDOW_SECS))
      .accountsStrict({ authority: merchant.publicKey, merchant: merchantPk, product, point: point0, systemProgram: SystemProgram.programId })
      .signers([merchant])
      .rpc());
  } else {
    if (prod.price.toNumber() !== PRICE || prod.capBps !== CAP_BPS || prod.windowSecs.toNumber() !== WINDOW_SECS)
      console.warn(`warn: CAMKIT-01 is price ${prod.price} cap_bps ${prod.capBps} window ${prod.windowSecs}, expected ${PRICE}/${CAP_BPS}/${WINDOW_SECS}`);
    skip("list_product CAMKIT-01");
  }

  const marketWatch = keys["market-watch"].publicKey;
  const [policy] = agentPolicyPda(merchantPk, marketWatch);
  if (!(await conn.getAccountInfo(policy))) {
    sent("grant_agent market-watch", await program.methods
      .grantAgent(marketWatch, 2000, new BN(60))
      .accountsStrict({ authority: merchant.publicKey, merchant: merchantPk, policy, systemProgram: SystemProgram.programId })
      .signers([merchant])
      .rpc());
  } else skip("grant_agent market-watch");

  // web/.env.local: last run wins for these keys; everything else is kept.
  const envFile = path.join(ROOT, "web/.env.local");
  const before = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
  const after = mergeEnv(before, {
    NEXT_PUBLIC_RPC_URL: RPC[cluster],
    NEXT_PUBLIC_PROGRAM_ID: idl.address,
    NEXT_PUBLIC_MINT: mint.toBase58(),
    NEXT_PUBLIC_MERCHANT: merchantPk.toBase58(),
    NEXT_PUBLIC_PRODUCT: product.toBase58(),
    NEXT_PUBLIC_KEEPER_PUBKEY: keys["claim-keeper"].publicKey.toBase58(),
    MARKET_WATCH_KEYPAIR: bs58.encode(keys["market-watch"].secretKey),
    CLAIM_KEEPER_KEYPAIR: bs58.encode(keys["claim-keeper"].secretKey),
  });
  if (fs.existsSync(envFile) && after === before) skip("web/.env.local");
  else (fs.writeFileSync(envFile, after, { mode: 0o600 }), console.log("web/.env.local: written"));

  // Summary, read back from the chain.
  const m = await program.account.merchant.fetch(merchantPk);
  const p = await program.account.product.fetch(product);
  const pt = await program.account.pricePoint.fetch(point0);
  const ap = await program.account.agentPolicy.fetch(policy);
  const row = (k: string, v: unknown) => console.log(`  ${k.padEnd(22)} ${v}`);
  console.log(`\nsummary (${cluster}, ${RPC[cluster]})`);
  row("program", `${programId}  ${ex("address", programId)}`);
  row("mint tUSDC", `${mint}  ${ex("address", mint)}`);
  row("merchant PDA", `${merchantPk}  ${ex("address", merchantPk)}`);
  row("vault", `${vault} amount ${await tokenBal(vault)}  ${ex("address", vault)}`);
  row("merchant.reserved", m.reserved.toString());
  row("merchant.claim_grace", m.claimGraceSecs.toString());
  row("merchant.proceeds", m.proceeds.toBase58());
  row("product CAMKIT-01", `${product}  ${ex("address", product)}`);
  row("  price/cap/window", `${p.price} / ${p.capBps} bps / ${p.windowSecs} s`);
  row("  point_count/active", `${p.pointCount} / ${p.active}`);
  row("price point #0", `${point0} price ${pt.price} source ${Object.keys(pt.source)[0]}`);
  row("agent policy", `${policy}  ${ex("address", policy)}`);
  row("  agent", ap.agent.toBase58());
  row("  max_drop/cooldown", `${ap.maxDropBps} bps / ${ap.cooldownSecs} s / active ${ap.active}`);
  for (const [name, kp] of Object.entries(keys)) {
    if (name === "tusdc-mint") continue;
    const sol = (await conn.getBalance(kp.publicKey)) / LAMPORTS_PER_SOL;
    const t = await tokenBal(getAssociatedTokenAddressSync(mint, kp.publicKey));
    row(name, `${kp.publicKey} ${sol} SOL${t === null ? "" : `, ${t} tUSDC base units`}  ${ex("address", kp.publicKey)}`);
  }
  console.log(sigs.length ? `\nsent ${sigs.length} tx:\n${sigs.map((s) => `  ${ex("tx", s)}`).join("\n")}` : "\nsent 0 tx");
}

main().catch((e) => {
  console.error(e); // SendTransactionError prints its program logs too
  process.exit(1);
});
