// Full user journey on a LOCAL validator with real signing in Chromium (Demo wallet, keys from KEYS_DIR).
// Every step sends real transactions: never point this at devnet (it refuses a non-local RPC).
// Run (after scripts/devnet-setup.ts --cluster localnet and `next start` against that validator):
//   CLUSTER=localnet BASE_URL=http://127.0.0.1:3417 RPC_URL=http://127.0.0.1:28899 pnpm demo:qa
// Leave SUPABASE_* out of web/.env.local for this: with it, localnet Run now rows land in the production run log.
// next start needs SITE_URL=<BASE_URL> so Market Watch reads the local /mock pages.
// Writes OUT_DIR/results.json, OUT_DIR/journey.log and numbered screenshots.
import fs from "node:fs";
import path from "node:path";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { PublicKey, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import type { Page } from "playwright";
import { fetchMerchant, fetchProduct, fetchReceiptsByBuyer, fetchVaultAmount, toReceiptLike } from "../../web/lib/accounts";
import { merchantPda, productPda } from "../../web/lib/pda";
import { getReadonlyProgram } from "../../web/lib/program";
import { configFromEnv, connectFromHeader, Harness, loadKeypair, pickDemoWallet, poll, ROOT, type Actor } from "./harness";

const SKU = "CAMKIT-01";
const TTS_BUDGET = 1500; // characters sent to ElevenLabs in one run

async function main() {
  const cfg = configFromEnv({ cluster: "localnet" });
  if (cfg.cluster !== "localnet" || !/127\.0\.0\.1|localhost/.test(cfg.rpcUrl)) throw new Error("qa.ts sends transactions: localnet only");

  type Result = { step: string; ok: boolean; ms: number; detail: string[] };
  const results: Result[] = [];
  let detail: string[] = [];
  const say = (s: string) => (detail.push(s), h.note(`  ${s}`));
  function check(cond: unknown, msg: string): asserts cond {
    if (!cond) throw new Error(msg);
    say(`ok: ${msg}`);
  }

  const h = await Harness.launch(cfg);
  const program = getReadonlyProgram(h.connection);
  const merchantKey = loadKeypair(cfg, "merchant").publicKey;
  const [MERCHANT] = merchantPda(merchantKey, program.programId);
  const [PRODUCT] = productPda(MERCHANT, SKU, program.programId);
  const KEEPER = loadKeypair(cfg, "claim-keeper").publicKey;
  const MINT = (await fetchMerchant(program, MERCHANT))!.mint;

  async function step(name: string, fn: () => Promise<void>) {
    detail = [];
    const t = Date.now();
    h.note(`STEP ${name}`);
    try {
      await fn();
      results.push({ step: name, ok: true, ms: Date.now() - t, detail });
    } catch (e) {
      const msg = e instanceof Error ? e.message.split("\n")[0] : String(e);
      detail.push(`FAIL: ${msg}`);
      h.note(`  FAIL: ${msg}`);
      for (const a of h.actors) await a.shot(`FAIL-${name}`).catch(() => {});
      results.push({ step: name, ok: false, ms: Date.now() - t, detail });
    }
  }

  // ---- reads -------------------------------------------------------------------------------------------------
  const statsOf = (page: Page) =>
    page.$$eval("[data-stat]", (els) =>
      Object.fromEntries(els.map((e) => [e.getAttribute("data-stat"), e.querySelector("p.num > span")?.textContent?.trim() ?? ""])),
    );
  /** Dashboard Vault / Reserved / Available / Total paid against the docs/SUBMISSION.md table, and against the chain. */
  async function expectStats(m: Actor, label: string, want: [string, string, string, string]) {
    const keys = ["Vault", "Reserved", "Available", "Total paid"];
    const same = (s: Record<string, string>) => keys.every((k, i) => s[k] === want[i]);
    const got = await poll(() => statsOf(m.page), same, 25_000);
    const acc = (await fetchMerchant(program, MERCHANT))!;
    const vault = await fetchVaultAmount(program, MERCHANT);
    const fmt = (b: bigint) => (Number(b) / 1e6).toFixed(2);
    const chain = [fmt(vault), fmt(BigInt(acc.reserved.toString())), fmt(vault - BigInt(acc.reserved.toString())), fmt(BigInt(acc.totalPaid.toString()))];
    say(`${label}: UI ${keys.map((k) => got[k]).join(" / ")}; chain ${chain.join(" / ")}; expected ${want.join(" / ")}`);
    check(same(got), `dashboard ${label} = ${want.join(" / ")}`);
    check(chain.every((c, i) => c === want[i]), `chain ${label} = ${want.join(" / ")}`);
  }
  const currentPrice = (page: Page) => page.locator('div:has(> p:text-is("Current price")) > p.num > span').first().textContent();
  async function expectPrice(m: Actor, want: string) {
    const got = await poll(() => currentPrice(m.page), (v) => v?.trim() === want, 20_000);
    check(got?.trim() === want, `merchant price shows ${want}`);
  }
  async function newestReceipt(buyer: string) {
    const list = await fetchReceiptsByBuyer(program, new PublicKey(buyer));
    list.sort((a, b) => b.account.purchaseTs.cmp(a.account.purchaseTs));
    return list[0];
  }
  const tokenUi = async (owner: PublicKey) =>
    (await h.connection.getTokenAccountBalance(getAssociatedTokenAddressSync(MINT, owner)).catch(() => null))?.value.uiAmountString ?? "none";
  // The program reads the cluster clock; the UI reads the browser clock. Wait on the chain's.
  const chainNow = async () => (await h.connection.getBlockTime(await h.connection.getSlot("confirmed"))) ?? 0;
  const untilChain = async (ts: number, why: string) => {
    const left = ts - (await chainNow());
    if (left > 0) say(`waiting ~${left} s of chain time: ${why}`);
    await poll(chainNow, (t) => t >= ts, (left + 60) * 1000, 1000);
  };
  // A freshly started solana-test-validator runs ~30 s behind wall time for its first minutes (seen 28 Nov);
  // the Expire button (browser clock) then enables before the program allows it.
  const skew = Math.floor(Date.now() / 1000) - (await chainNow());
  h.note(`chain clock skew ${skew} s (wall - chain)`);
  if (Math.abs(skew) > 5) {
    h.note("waiting for the validator clock to catch up (|skew| <= 5 s, up to 5 min)");
    await poll(async () => Math.floor(Date.now() / 1000) - (await chainNow()), (s) => Math.abs(s) <= 5, 300_000, 5_000);
  }

  // ---- TTS budget: count what goes to /api/voice/speak and refuse past the budget -----------------------------------
  let ttsChars = 0;
  const tts: { status: number; type: string | null; chars: number }[] = [];
  async function guardTts(a: Actor) {
    await a.page.route("**/api/voice/speak", async (route) => {
      const text = String((route.request().postDataJSON() as { text?: string } | null)?.text ?? "");
      if (ttsChars + text.length > TTS_BUDGET) return route.abort();
      ttsChars += text.length;
      const res = await route.fetch();
      tts.push({ status: res.status(), type: res.headers()["content-type"] ?? null, chars: text.length });
      await route.fulfill({ response: res });
    });
  }

  // ---- keeper process ----------------------------------------------------------------------------------------------
  let keeper = null as ChildProcessWithoutNullStreams | null;
  const keeperOut: string[] = [];
  function startKeeper() {
    keeper = spawn("pnpm", ["--filter", "web", "keeper", "--paused"], { cwd: ROOT, env: process.env, detached: true });
    const add = (b: Buffer) => b.toString().split("\n").filter(Boolean).forEach((l) => (keeperOut.push(l), h.note(`  [keeper] ${l.slice(0, 220)}`)));
    keeper.stdout.on("data", add);
    keeper.stderr.on("data", add);
  }
  const keeperSaid = (re: RegExp, ms = 30_000) => poll(async () => keeperOut.some((l) => re.test(l)), (v) => v, ms);

  // ---- actors ------------------------------------------------------------------------------------------------------
  const merchant = await h.actor("merchant", "merchant");
  const buyer1 = await h.actor("buyer1", "buyer1");
  const buyer2 = await h.actor("buyer2", "buyer2");
  await guardTts(merchant);
  const state: Record<string, string> = {};

  await step("landing", async () => {
    const p = buyer1.page;
    await buyer1.goto("/");
    await p.locator("h1").first().waitFor();
    await p.waitForTimeout(2500);
    check((await p.locator("canvas").count()) > 0, "landing renders a canvas (3D hero)");
    await buyer1.shot("landing-top");
    const height = await p.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < height; y += 900) {
      await p.mouse.wheel(0, 900);
      await p.waitForTimeout(350);
    }
    await p.waitForTimeout(800);
    await buyer1.shot("landing-bottom");
    check(buyer1.errors.length === 0, `no console errors on / (${buyer1.errors.length})`);
  });

  await step("connect-merchant", async () => {
    const p = merchant.page;
    await merchant.goto("/connect");
    await p.getByRole("button", { name: "Connect wallet & continue" }).click();
    await pickDemoWallet(p);
    await p.waitForURL("**/merchant", { timeout: 20_000 });
    check(true, "merchant wallet: Continue lands on /merchant (on-chain role)");
    await merchant.goto("/connect");
    const radio = p.getByRole("radio", { name: /I'm the merchant/ });
    await poll(() => radio.getAttribute("aria-checked"), (v) => v === "true", 15_000);
    check((await radio.getAttribute("aria-checked")) === "true", "merchant role pre-selected");
    check(await radio.getByText("this wallet").isVisible(), '"this wallet" tag on the merchant role');
    await merchant.shot("connect-merchant");
    await p.getByRole("radio", { name: /I'm buying/ }).click();
    check(await p.getByRole("button", { name: "Continue to the shop" }).isVisible(), "switching to buyer offers Continue to the shop");
    check((await p.getByRole("status").filter({ hasText: "isn't the merchant" }).count()) === 0, "no read-only note for the authority");
  });

  await step("connect-buyer-readonly", async () => {
    const p = buyer1.page;
    await buyer1.goto("/connect");
    await p.getByRole("button", { name: "Connect wallet & continue" }).click();
    await pickDemoWallet(p);
    await p.waitForURL("**/shop", { timeout: 20_000 });
    check(true, "buyer wallet: Continue lands on /shop");
    await buyer1.goto("/connect");
    await p.getByRole("radio", { name: /I'm buying/ }).getByText("this wallet").waitFor({ timeout: 15_000 });
    await p.getByRole("radio", { name: /I'm the merchant/ }).click();
    const note = p.getByRole("status").filter({ hasText: "isn't the merchant" });
    await note.waitFor({ timeout: 5_000 });
    say(`note: ${(await note.textContent())?.trim()}`);
    check(true, "read-only note for a non-authority merchant choice");
    await buyer1.shot("connect-readonly-note");
    await p.getByRole("button", { name: "Continue to the dashboard" }).click();
    await p.waitForURL("**/merchant");
    await p.getByText("to use controls").waitFor({ timeout: 15_000 });
    check(await p.getByRole("button", { name: "Set price to 16.00" }).isDisabled(), "non-authority dashboard is read-only");
    await buyer2.goto("/shop");
    await connectFromHeader(buyer2.page, buyer2.pubkey!);
    check(true, "buyer2 connects from the header button");
  });

  await step("merchant-initial", async () => {
    await merchant.goto("/merchant");
    await expectStats(merchant, "initial", ["200.00", "0.00", "200.00", "0.00"]);
    await expectPrice(merchant, "20.00");
    await merchant.page.getByText("1 point", { exact: true }).first().waitFor({ timeout: 10_000 });
    check(true, "price history: 1 point");
    await merchant.shot("merchant-initial");
  });

  const toggle = () => merchant.page.getByRole("switch", { name: /Turn (on|off)/ });
  await step("window-60s-on", async () => {
    await toggle().click();
    await poll(() => toggle().getAttribute("aria-checked"), (v) => v === "true", 20_000);
    check((await toggle().getAttribute("aria-checked")) === "true", "60 s demo window on");
    check(await merchant.page.getByText("Window is 60 s").isVisible(), "demo window banner shown");
    check((await fetchProduct(program, PRODUCT))!.windowSecs.toNumber() === 60, "chain window_secs = 60");
    await merchant.shot("window-on");
  });

  async function buy(a: Actor, keeperOptIn: boolean) {
    const p = a.page;
    await a.goto("/shop");
    await connectFromHeader(p, a.pubkey!);
    const sw = p.getByRole("switch", { name: /Let Claim Keeper claim for me/ });
    await sw.waitFor({ state: "attached" });
    if ((await sw.isChecked()) !== keeperOptIn) await p.getByText("Let Claim Keeper claim for me").click();
    check((await sw.isChecked()) === keeperOptIn, `Claim Keeper toggle ${keeperOptIn ? "on" : "off"}`);
    const btn = p.getByRole("button", { name: "Buy for 20.00 tUSDC" });
    await poll(() => btn.isEnabled(), (v) => v, 20_000);
    await btn.click();
    await p.getByRole("status").filter({ hasText: "Bought. Your rebate is reserved on-chain." }).waitFor({ timeout: 30_000 });
    check(true, "Bought status shown");
    const r = await newestReceipt(a.pubkey!);
    const like = toReceiptLike(r.account);
    say(`receipt ${r.publicKey.toBase58()} window ${like.deadlineTs - like.purchaseTs} s delegate ${like.claimDelegate ?? "none"}`);
    return { key: r.publicKey.toBase58(), like };
  }

  let tA = 0;
  await step("buy-buyer1-60s", async () => {
    const r = await buy(buyer1, false);
    state.A = r.key;
    tA = Number(r.like.purchaseTs);
    check(r.like.deadlineTs - r.like.purchaseTs === BigInt(60) && r.like.claimDelegate === null, "60 s receipt, no delegate");
    await buyer1.shot("shop-bought-60s");
    await expectStats(merchant, "after 60 s buy", ["200.00", "4.00", "196.00", "0.00"]);
  });

  await step("window-60s-off", async () => {
    await toggle().click();
    await poll(() => toggle().getAttribute("aria-checked"), (v) => v === "false", 20_000);
    check((await fetchProduct(program, PRODUCT))!.windowSecs.toNumber() === 600, "chain window_secs = 600 again");
  });

  await step("buy-buyer2-keeper", async () => {
    const r = await buy(buyer2, true);
    state.B = r.key;
    check(r.like.claimDelegate === KEEPER.toBase58() && r.like.deadlineTs - r.like.purchaseTs === BigInt(600), "600 s receipt delegated to Claim Keeper");
    await expectStats(merchant, "after prep", ["200.00", "8.00", "192.00", "0.00"]);
  });

  await step("buy-buyer1-oncamera", async () => {
    const r = await buy(buyer1, false);
    state.C = r.key;
    await expectStats(merchant, "after the buy at 20", ["200.00", "12.00", "188.00", "0.00"]);
  });

  await step("receipts-page", async () => {
    const p = buyer1.page;
    await buyer1.goto("/receipts");
    const rows = p.locator("main ul > li");
    await poll(() => rows.count(), (n) => n === 2, 20_000);
    check((await rows.count()) === 2, "buyer1 sees 2 receipts");
    const row = rows.filter({ has: p.locator(`a[href="/claim/${state.C}"]`) });
    check(await row.getByText("Best price point").isVisible(), "ring panel (window / claim period / best point) shown");
    check((await row.locator("svg").count()) > 2, "ring and gap bars render SVG");
    await buyer1.shot("receipts-two");
    await row.getByRole("button", { name: "Turn on" }).click();
    await row.getByText("On", { exact: true }).waitFor({ timeout: 20_000 });
    check(true, "delegate Turn on -> On");
    await row.getByRole("button", { name: "Turn off" }).click();
    await row.getByText("Off", { exact: true }).waitFor({ timeout: 20_000 });
    check(toReceiptLike((await program.account.receipt.fetch(state.C))!).claimDelegate === null, "delegate Turn off -> none on chain");
  });

  await step("blink-api-before-drop", async () => {
    const base = `${cfg.baseUrl}/api/actions/claim/${state.C}`;
    const get = await fetch(base);
    const g = (await get.json()) as { title?: string; label?: string; disabled?: boolean };
    say(`GET ${get.status} title "${g.title}" label "${g.label}" disabled ${g.disabled ?? false}`);
    check(get.ok && g.disabled === true && g.label === "Nothing to claim", "Blink GET before any drop: disabled, Nothing to claim");
    const post = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: buyer1.pubkey }) });
    const pj = (await post.json()) as { message?: string };
    say(`POST ${post.status} ${pj.message ?? ""}`);
    check(post.status === 400 && /no price drop/.test(pj.message ?? ""), "Blink POST before any drop: 400 with the reason");
    const aj = await (await fetch(`${cfg.baseUrl}/actions.json`)).json();
    say(`actions.json ${JSON.stringify(aj)}`);
  });

  // Paused through the cuts, as in the recording: it must see buyer2's claim and send nothing.
  await step("keeper-start-paused", async () => {
    startKeeper();
    check(await keeperSaid(/\[paused\] sending nothing/), "keeper started paused");
  });

  await step("set-price-16-20-buttons", async () => {
    await untilChain(tA + 61, "the cut must land after the 60 s receipt's window");
    await merchant.goto("/merchant");
    await expectPrice(merchant, "20.00");
    await merchant.page.getByRole("button", { name: "Set price to 16.00" }).click();
    await expectPrice(merchant, "16.00");
    await merchant.page.getByRole("button", { name: "Set price to 20.00" }).click();
    await expectPrice(merchant, "20.00");
    await merchant.page.getByText("3 points", { exact: true }).first().waitFor({ timeout: 15_000 });
    check(true, "price history: #1 = 16, #2 = 20 (3 points)");
    check(await keeperSaid(new RegExp(`\\[paused\\] would claim 4\\.00 tUSDC for buyer ${buyer2.pubkey}.*point #1`)), "paused keeper sees the cut (point #1) and sends nothing");
    await merchant.page.getByRole("table", { name: "Price history" }).scrollIntoViewIfNeeded();
    await merchant.shot("price-history-dodge");
    await merchant.page.evaluate(() => window.scrollTo(0, 0));
  });

  await step("voice-set-16", async () => {
    const p = merchant.page;
    const box = p.locator("#voice-text");
    await box.scrollIntoViewIfNeeded();
    await box.fill("drop the price to 16");
    const intent = p.waitForResponse((r) => r.url().endsWith("/api/voice/intent"), { timeout: 30_000 });
    await p.getByRole("button", { name: "Send", exact: true }).click();
    const ir = await intent;
    check(ir.status() === 200, `intent route 200 (got ${ir.status()})`);
    const card = p.locator('[aria-labelledby="voice-confirm"]');
    await card.getByText("Set the price to 16.00 tUSDC").waitFor({ timeout: 20_000 });
    check(true, "confirmation card: Set the price to 16.00 tUSDC");
    await poll(async () => (await card.textContent()) ?? "", (t) => !t.includes("Reading open receipts"), 15_000);
    say(`card: ${(await card.locator("dl").innerText()).replace(/\s+/g, " ")}`);
    await poll(async () => tts.length, (n) => n > 0, 20_000);
    check(tts[0]?.status === 200 && tts[0]?.type?.startsWith("audio/"), `ElevenLabs audio for the card line (${JSON.stringify(tts[0])})`);
    await card.scrollIntoViewIfNeeded();
    await merchant.shot("voice-confirm-card");
    await card.getByRole("button", { name: "Sign set_price" }).click();
    await expectPrice(merchant, "16.00");
    await p.getByText("Done. The price is now 16.00 tUSDC.").first().waitFor({ timeout: 15_000 });
    check(true, "voice reply: Done. The price is now 16.00 tUSDC.");
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.getByRole("button", { name: "Set price to 20.00" }).click();
    await expectPrice(merchant, "20.00");
    check(true, "restored 20 (5 points)");
  });

  await step("claim-buyer1-blink-page", async () => {
    const p = buyer1.page;
    await buyer1.goto(`/claim/${state.C}`);
    const btn = p.getByRole("button", { name: "Claim 4.00 tUSDC" });
    await btn.waitFor({ timeout: 20_000 });
    check(await p.getByText("You're owed").isVisible(), "You're owed 4.00");
    await buyer1.shot("claim-page-owed");
    const blink = `${cfg.baseUrl}/api/actions/claim/${state.C}`;
    const g = (await (await fetch(blink)).json()) as { label?: string; disabled?: boolean };
    say(`Blink GET after the drop: label "${g.label}" disabled ${g.disabled ?? false}`);
    check(!g.disabled, "Blink GET after the drop: enabled");
    const post = await fetch(blink, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: buyer1.pubkey }) });
    const pj = (await post.json()) as { transaction?: string; message?: string };
    say(`Blink POST ${post.status} "${pj.message ?? ""}"`);
    const btx = pj.transaction ? Transaction.from(Buffer.from(pj.transaction, "base64")) : null;
    check(post.ok && btx?.feePayer?.toBase58() === buyer1.pubkey && btx.instructions.some((i) => i.programId.equals(program.programId)), "Blink POST builds the claim tx (fee payer buyer1; not sent)");
    const before = await tokenUi(new PublicKey(buyer1.pubkey!));
    await btn.click();
    await p.getByText("Paid out").first().waitFor({ timeout: 30_000 });
    await p.waitForTimeout(600);
    await buyer1.shot("claim-page-burst");
    const after = await tokenUi(new PublicKey(buyer1.pubkey!));
    say(`buyer1 tUSDC ${before} -> ${after}`);
    check(Number(after) - Number(before) === 4, "buyer1 +4 tUSDC");
    await expectStats(merchant, "after claim 4", ["196.00", "8.00", "188.00", "4.00"]);
    const done = (await (await fetch(blink)).json()) as { disabled?: boolean; label?: string };
    say(`Blink GET after claim: disabled ${done.disabled} label "${done.label}"`);
    check(done.disabled === true, "Blink is disabled after the claim");
  });

  await step("claim-again-notopen", async () => {
    const p = buyer1.page;
    await p.getByRole("button", { name: "Claim again" }).click();
    const st = p.getByRole("status").filter({ hasText: /NotOpen|failed/ });
    await st.waitFor({ timeout: 30_000 });
    const text = (await st.innerText()).replace(/\s+/g, " ");
    say(`claim page: ${text}`);
    check(/NotOpen/.test(text) && /Signature/.test(text), "claim page shows the on-chain NotOpen refusal with its signature");
    await buyer1.shot("claim-again-notopen");
    await buyer1.goto("/receipts");
    const row = p.locator("main ul > li").filter({ has: p.locator(`a[href="/claim/${state.C}"]`) });
    await row.getByRole("button", { name: "Claim again" }).click();
    const box = row.getByRole("status").filter({ hasText: "Refused on-chain" });
    await box.waitFor({ timeout: 30_000 });
    check(/NotOpen/.test(await box.innerText()), "receipts page Claim again: Refused on-chain, NotOpen");
  });

  await step("expire-60s-receipt", async () => {
    const p = merchant.page;
    await merchant.goto("/merchant");
    const a = toReceiptLike((await program.account.receipt.fetch(state.A))!);
    await untilChain(Number(a.deadlineTs) + 30 + 1, "expire needs deadline + 30 s grace on the chain clock");
    const row = p.getByRole("table", { name: "Receipts" }).locator("tr", { has: p.getByRole("button", { name: "Expire", exact: true }) });
    await poll(() => row.count(), (n) => n >= 1, 20_000);
    check((await row.count()) === 1, "exactly one receipt is expirable (buyer1's 60 s)");
    await row.scrollIntoViewIfNeeded();
    await row.getByRole("button", { name: "Expire" }).click();
    const status = await poll(async () => toReceiptLike((await program.account.receipt.fetch(state.A))!).status, (s) => s === "expired", 20_000);
    check(status === "expired", "receipt A expired on chain");
    await p.evaluate(() => window.scrollTo(0, 0));
    await expectStats(merchant, "after expire", ["196.00", "4.00", "192.00", "4.00"]);
    await merchant.shot("after-expire");
  });

  await step("receipts-close", async () => {
    const p = buyer1.page;
    await buyer1.goto("/receipts");
    const rows = p.locator("main ul > li");
    await poll(() => rows.count(), (n) => n === 2, 20_000);
    const sol0 = await h.connection.getBalance(new PublicKey(buyer1.pubkey!));
    for (let i = 0; i < 2; i++) {
      await p.getByRole("button", { name: /Close and get/ }).first().click();
      await poll(() => rows.count(), (n) => n === 1 - i, 20_000);
    }
    const sol1 = await h.connection.getBalance(new PublicKey(buyer1.pubkey!));
    say(`buyer1 SOL +${(sol1 - sol0) / 1e9}`);
    check((await rows.count()) === 0 && sol1 > sol0, "both closed receipts gone, rent returned");
    await buyer1.shot("receipts-closed");
  });

  await step("vault-fund-withdraw", async () => {
    const p = merchant.page;
    await merchant.goto("/merchant");
    await expectStats(merchant, "before vault", ["196.00", "4.00", "192.00", "4.00"]);
    await p.getByLabel("Fund amount (tUSDC)").fill("5");
    await p.getByRole("button", { name: "Fund", exact: true }).click();
    await expectStats(merchant, "after fund 5", ["201.00", "4.00", "197.00", "4.00"]);
    await p.getByLabel("Withdraw amount (tUSDC)").fill("5");
    await p.getByRole("button", { name: "Withdraw", exact: true }).click();
    await expectStats(merchant, "after withdraw 5", ["196.00", "4.00", "192.00", "4.00"]);
  });

  await step("pay-api", async () => {
    const url = `${cfg.baseUrl}/api/pay/${PRODUCT.toBase58()}`;
    const g = await fetch(url);
    const gj = (await g.json()) as { label?: string; icon?: string };
    say(`GET ${g.status} ${JSON.stringify(gj)}`);
    check(g.ok && !!gj.label && !!gj.icon, "Solana Pay GET: label + icon");
    const post = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: buyer2.pubkey }) });
    const pj = (await post.json()) as { transaction?: string; message?: string };
    say(`POST ${post.status} message "${pj.message ?? ""}"`);
    check(post.ok && !!pj.transaction, "Solana Pay POST builds a transaction");
    const tx = Transaction.from(Buffer.from(pj.transaction!, "base64"));
    check(tx.feePayer?.toBase58() === buyer2.pubkey && tx.instructions.some((i) => i.programId.equals(program.programId)), "pay tx: fee payer buyer2, axios buy ix (not sent)");
  });

  await step("shop-qr-pollar", async () => {
    const p = buyer2.page;
    await buyer2.goto("/shop");
    const qr = p.getByAltText(/Solana Pay QR code/);
    await qr.waitFor({ timeout: 20_000 });
    const href = await p.getByRole("link", { name: /Open in wallet/ }).getAttribute("href");
    check(href === `solana:${cfg.baseUrl}/api/pay/${PRODUCT.toBase58()}`, `QR link ${href}`);
    const pollar = p.getByRole("button", { name: /Pay with Pollar/ });
    await pollar.scrollIntoViewIfNeeded();
    await pollar.click();
    await p.waitForTimeout(3000);
    const dialogs = await p.getByText("Log in or sign up").count(); // Pollar's modal has no role="dialog"
    await buyer2.shot("pollar-modal");
    // Pollar's config API answers only the app's registered origins: on 127.0.0.1 the browser blocks it (CORS).
    const cors = buyer2.errors.some((e) => /pollar\.xyz.*CORS/.test(e));
    if (!dialogs && cors && /127\.0\.0\.1|localhost/.test(cfg.baseUrl)) say("Pollar modal not testable here: its config API blocks this origin (CORS); check it on the deployed site");
    else check(dialogs > 0, `Pollar login modal opened (${dialogs} dialog/iframe)`);
    await p.keyboard.press("Escape");
  });

  await step("agent-run-now", async () => {
    const p = merchant.page;
    await merchant.goto("/agent");
    await p.getByText("Merchant mode").waitFor({ timeout: 20_000 });
    await merchant.shot("agent-before");
    const res = p.waitForResponse((r) => r.url().endsWith("/api/agent/run-now"), { timeout: 70_000 });
    await p.getByRole("button", { name: "Run now" }).click();
    const r = await res;
    const body = (await r.json()) as { ok: boolean; runs: { action: string; url: string; decision: { reasons?: string[] } }[]; error?: string };
    for (const run of body.runs) say(`run ${run.action} ${run.url.replace(cfg.baseUrl, "")}: ${(run.decision.reasons ?? []).join("; ").slice(0, 160)}`);
    check(r.status() === 200 && body.ok, `run-now 200 ok (${body.error ?? ""})`);
    check(body.runs.some((x) => x.action === "propose" && x.url.includes("/mock/rival")), "a proposal for the rival listing");
    const sentence = p.getByText(/Cutting to 15\.00 costs 4\.00 tUSDC across 1 open receipt/).first();
    await sentence.waitFor({ timeout: 20_000 });
    check(true, "proposal: Cutting to 15.00 costs 4.00 tUSDC across 1 open receipt");
    check(await p.getByText("Same item").first().isVisible(), "model verdict: Same item");
    await p.waitForTimeout(1500);
    await merchant.shot("agent-proposal");
    // Without Supabase only this page session's runs exist (D10): check the charts now, before any navigation.
    const charts = p.getByRole("region", { name: "Market Watch charts" });
    await charts.scrollIntoViewIfNeeded();
    await p.waitForTimeout(1200);
    const txt = (await charts.innerText()).replace(/\s+/g, " ");
    say(`charts: ${txt.slice(0, 240)}`);
    check(!/No runs yet/.test(txt), "agent charts update with the run");
    await merchant.shot("agent-charts");
    await p.evaluate(() => window.scrollTo(0, 0));
    const n = tts.length;
    await p.getByRole("button", { name: "Read aloud" }).click();
    await poll(async () => tts.length, (k) => k > n, 20_000);
    check(tts[n]?.status === 200 && tts[n]?.type?.startsWith("audio/"), `Read aloud audio (${JSON.stringify(tts[n])})`);
  });

  await step("agent-approve-keeper-claim", async () => {
    const p = merchant.page;
    await p.getByRole("button", { name: "Approve: set price to 15.00" }).click();
    await poll(async () => (await fetchProduct(program, PRODUCT))!.price.toString(), (v) => v === "15000000", 20_000);
    check((await fetchProduct(program, PRODUCT))!.price.toString() === "15000000", "Approve signed set_price 15");
    const before = await tokenUi(new PublicKey(buyer2.pubkey!));
    keeper!.stdin.write("\n");
    check(await keeperSaid(/^resumed/), "keeper resumed on Enter");
    check(await keeperSaid(new RegExp(`claimed 4\\.00 tUSDC for buyer ${buyer2.pubkey}`), 40_000), "keeper claimed 4.00 for buyer2");
    const line = keeperOut.find((l) => l.startsWith("claimed "))!;
    const sig = / sig (\w+)/.exec(line)![1];
    const t = await h.connection.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    const keys = t!.transaction.message.getAccountKeys().staticAccountKeys.map((k) => k.toBase58());
    const ata = getAssociatedTokenAddressSync(MINT, new PublicKey(buyer2.pubkey!)).toBase58();
    const post = t!.meta!.postTokenBalances!.find((b) => keys[b.accountIndex] === ata);
    const pre = t!.meta!.preTokenBalances!.find((b) => keys[b.accountIndex] === ata);
    say(`keeper tx ${sig}: fee payer ${keys[0]}, buyer2 ATA ${pre?.uiTokenAmount.uiAmountString} -> ${post?.uiTokenAmount.uiAmountString}`);
    check(keys[0] === KEEPER.toBase58(), "signer / fee payer = keeper");
    check(Number(post?.uiTokenAmount.uiAmountString) - Number(pre?.uiTokenAmount.uiAmountString) === 4, "destination = buyer2's token account, +4");
    say(`buyer2 tUSDC ${before} -> ${await tokenUi(new PublicKey(buyer2.pubkey!))}`);
    await p.getByText("The price is already 15.00.").waitFor({ timeout: 15_000 });
    check(true, "proposal card: The price is already 15.00.");
    await merchant.shot("agent-after-approve");
    await merchant.goto("/merchant");
    await expectStats(merchant, "after the keeper claim", ["192.00", "0.00", "192.00", "8.00"]);
    await merchant.page.getByText("claimed by Claim Keeper").first().waitFor({ timeout: 20_000 });
    check(true, 'receipts table: "claimed by Claim Keeper"');
    await merchant.page.getByRole("table", { name: "Receipts" }).scrollIntoViewIfNeeded();
    await merchant.shot("merchant-final-table");
    await merchant.page.evaluate(() => window.scrollTo(0, 0));
    await merchant.shot("merchant-final");
  });

  // ---- report --------------------------------------------------------------------------------------------------------
  if (keeper?.pid) process.kill(-keeper.pid, "SIGINT"); // the whole group: pnpm and its tsx child
  const errors = Object.fromEntries(h.actors.map((a) => [a.name, a.errors]));
  fs.writeFileSync(path.join(cfg.outDir, "results.json"), JSON.stringify({ results, errors, tts, ttsChars, state, keeper: keeperOut }, null, 2));
  fs.writeFileSync(path.join(cfg.outDir, "journey.log"), h.log.join("\n") + "\n");
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} steps passed; TTS chars ${ttsChars}`);
  for (const r of results.filter((x) => !x.ok)) console.log(`FAILED ${r.step}: ${r.detail.at(-1)}`);
  for (const [n, e] of Object.entries(errors)) if (e.length) console.log(`${n} console errors:\n  ${[...new Set(e)].join("\n  ")}`);
  await h.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
