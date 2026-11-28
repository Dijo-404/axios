// DRY shot list: navigates the video's pages with no wallet and sends nothing, and checks that every selector the
// recording relies on exists on the deployed build. Safe against production and devnet.
//   BASE_URL=https://axios-xi-seven.vercel.app pnpm exec tsx scripts/demo-record/shots.ts
// Optional RECEIPT=<receipt pubkey> also opens /claim/<receipt>. Writes OUT_DIR/shots.json and screenshots.
import fs from "node:fs";
import path from "node:path";
import type { Locator, Page } from "playwright";
import { configFromEnv, Harness, ROOT } from "./harness";

type Check = [string, (p: Page) => Locator];
type Shot = { path: string; checks: Check[]; scroll?: boolean };

const stat = (k: string): Check => [`stat ${k}`, (p) => p.locator(`[data-stat="${k}"]`)];
const SHOTS: Shot[] = [
  { path: "/", scroll: true, checks: [["hero h1", (p) => p.locator("h1")], ["3D canvas", (p) => p.locator("canvas")]] },
  {
    path: "/connect",
    checks: [
      ["role radio: buying", (p) => p.getByRole("radio", { name: /I'm buying/ })],
      ["role radio: merchant", (p) => p.getByRole("radio", { name: /I'm the merchant/ })],
      ["Connect wallet & continue", (p) => p.getByRole("button", { name: "Connect wallet & continue" })],
    ],
  },
  {
    path: "/shop",
    checks: [
      ["Buy button", (p) => p.getByRole("button", { name: /Buy for \d+\.\d\d tUSDC/ })],
      ["Claim Keeper switch", (p) => p.getByRole("switch", { name: /Let Claim Keeper claim for me/ })],
      ["Solana Pay QR", (p) => p.getByAltText(/Solana Pay QR code/)],
      ["Pay with Pollar", (p) => p.getByRole("button", { name: /Pay with Pollar/ })],
      ["header wallet button", (p) => p.locator(".wallet-adapter-button-trigger")],
    ],
  },
  { path: "/receipts", checks: [["Connect wallet (logged out)", (p) => p.getByRole("button", { name: "Connect wallet" })]] },
  {
    path: "/merchant",
    checks: [
      stat("Vault"),
      stat("Reserved"),
      stat("Available"),
      stat("Total paid"),
      ["Set price to 16.00", (p) => p.getByRole("button", { name: "Set price to 16.00" })],
      ["Set price to 20.00", (p) => p.getByRole("button", { name: "Set price to 20.00" })],
      ["60 s switch", (p) => p.getByRole("switch", { name: /Turn (on|off)/ })],
      ["voice text box", (p) => p.locator("#voice-text")],
      ["Price history table", (p) => p.getByRole("table", { name: "Price history" })],
      ["Receipts table", (p) => p.getByRole("table", { name: "Receipts" })],
    ],
  },
  {
    path: "/agent",
    checks: [
      ["Run now", (p) => p.getByRole("button", { name: "Run now" })],
      ["charts", (p) => p.getByRole("region", { name: "Market Watch charts" })],
    ],
  },
];

async function main() {
  const cfg = configFromEnv({ baseUrl: "https://axios-xi-seven.vercel.app", cluster: "devnet", outDir: path.join(ROOT, ".claude/qa/production") });
  const h = await Harness.launch(cfg);
  const viewer = await h.actor("dry", null);
  const page = viewer.page;
  const report: { path: string; ok: boolean; checks: Record<string, number>; values?: Record<string, string> }[] = [];
  const receipt = process.env.RECEIPT;
  const shots: Shot[] = receipt ? [...SHOTS, { path: `/claim/${receipt}`, checks: [["claim heading", (p) => p.locator("h1")]] }] : SHOTS;

  for (const s of shots) {
    h.note(`SHOT ${s.path}`);
    await viewer.goto(s.path);
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const checks: Record<string, number> = {};
    for (const [name, get] of s.checks) {
      checks[name] = await get(page).count();
      h.note(`  ${checks[name] ? "ok  " : "MISS"} ${name} (${checks[name]})`);
    }
    let values: Record<string, string> | undefined;
    if (s.path === "/merchant") {
      await page.waitForTimeout(2000);
      const stats = await page.$$eval("[data-stat]", (els) =>
        Object.fromEntries(els.map((e) => [e.getAttribute("data-stat")!, e.querySelector("p.num > span")?.textContent?.trim() ?? ""])),
      );
      const price = await page.locator('div:has(> p:text-is("Current price")) > p.num > span').first().textContent();
      const points = await page.getByRole("table", { name: "Price history" }).locator("tbody tr").allInnerTexts();
      const receipts = await page.getByRole("table", { name: "Receipts" }).locator("tbody tr").allInnerTexts();
      values = { ...stats, price: price?.trim() ?? "", pricePoints: points.join(" | ").replace(/\s+/g, " "), receiptRows: receipts.join(" | ").replace(/\s+/g, " ") };
      h.note(`  values ${JSON.stringify(values)}`);
    }
    await viewer.shot(s.path === "/" ? "landing" : s.path.slice(1).replace(/\//g, "-"));
    if (s.path === "/shop") {
      // Read-only: the Solana Pay GET (label + icon) and Pollar's login modal. No wallet, no sign-in, no tx.
      const href = await page.getByRole("link", { name: /Open in wallet/ }).getAttribute("href");
      const payUrl = href?.replace(/^solana:/, "") ?? "";
      const pay = payUrl ? await fetch(payUrl).then(async (r) => `${r.status} ${await r.text()}`, (e) => String(e)) : "no QR link";
      h.note(`  QR ${href}; GET ${pay.slice(0, 200)}`);
      await page.getByRole("button", { name: /Pay with Pollar/ }).click();
      await page.waitForTimeout(4000);
      // Pollar's modal has no role="dialog"; its heading text is the stable hook.
      const modal = await page.getByText("Log in or sign up").count();
      h.note(`  ${modal ? "ok  " : "MISS"} Pollar login modal (${modal})`);
      checks["Pollar login modal opens"] = modal;
      await viewer.shot("shop-pollar-modal");
      await page.keyboard.press("Escape");
    }
    if (s.scroll) {
      const height = await page.evaluate(() => document.body.scrollHeight);
      for (let y = 0; y < height; y += 900) {
        await page.mouse.wheel(0, 900);
        await page.waitForTimeout(300);
      }
      await viewer.shot("landing-bottom");
    }
    report.push({ path: s.path, ok: Object.values(checks).every((n) => n > 0), checks, values });
  }

  // The modal opens; with no wallet installed it lists none (expected in dry mode).
  await viewer.goto("/connect");
  await page.getByRole("button", { name: "Connect wallet & continue" }).click();
  const modal = page.locator(".wallet-adapter-modal");
  await modal.waitFor({ timeout: 10_000 }).catch(() => {});
  h.note(`  wallet modal opened: ${(await modal.count()) > 0}`);
  await viewer.shot("connect-modal");
  const listed = await page.locator(".wallet-adapter-modal-list button").allInnerTexts();
  h.note(`  wallets listed: ${listed.join(", ") || "none"}`);

  // The RPC host the deployed bundle reads from: the wallet adapter labels the chain from it (devnet vs mainnet).
  const rpcHosts = await page.evaluate(() => [
    ...new Set(performance.getEntriesByType("resource").map((e) => new URL(e.name).host).filter((host) => /rpc|solana/.test(host))),
  ]);
  h.note(`  RPC hosts seen: ${rpcHosts.join(", ") || "none"}`);

  fs.writeFileSync(path.join(cfg.outDir, "shots.json"), JSON.stringify({ base: cfg.baseUrl, report, errors: viewer.errors, rpcHosts }, null, 2));
  fs.writeFileSync(path.join(cfg.outDir, "shots.log"), h.log.join("\n") + "\n");
  console.log(`\n${report.filter((r) => r.ok).length}/${report.length} pages have every selector; console errors: ${viewer.errors.length}`);
  for (const e of [...new Set(viewer.errors)]) console.log(`  ${e}`);
  await h.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
