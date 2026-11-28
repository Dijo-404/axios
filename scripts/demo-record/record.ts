// Final take of the demo video on devnet: shot list a–i, real transactions, one clip per shot.
// Reuses qa.ts's steps and selectors; adds a drawn cursor with eased moves, smooth scrolls and one screencast per shot.
//   GPU=1 CLUSTER=devnet BASE_URL=https://axios-xi-seven.vercel.app OUT_DIR=.claude/media/raw pnpm exec tsx scripts/demo-record/record.ts
//   SHOTS=a,b,c,d,e,f,g,g3,d2,e2,g4,h,i,links (default all; "main" = b–g3, "post" = d2,e2,g4,h,i,links).
// b–g belong in one run: demo:prep's keeper receipt has a 600 s window, and the Approve in g must land inside it
// (28 Nov take: g started at +7:30 after a resume). A later run picks up OUT_DIR/state.json.
// Keys are read at runtime (wallet.ts signs in Node): no secret reaches a page, a clip, a log or OUT_DIR.
// Writes OUT_DIR/<shot>.webm + .mp4, tts-<n>.mp3, prep.log, keeper.log, evidence.log, links.log, run-now.json,
// state.json, shots.json and record.log.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from "node:child_process";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import type { Locator, Page } from "playwright";
import { fetchMerchant, fetchProduct, fetchVaultAmount, toReceiptLike } from "../../web/lib/accounts";
import { merchantPda, productPda } from "../../web/lib/pda";
import { getReadonlyProgram } from "../../web/lib/program";
import { configFromEnv, Harness, loadKeypair, pickDemoWallet, poll, ROOT, VIEWPORT, type Actor } from "./harness";

const SKU = "CAMKIT-01";
const TTS_BUDGET = 1500; // characters sent to ElevenLabs through the site in one run
const EXPLORER = "https://explorer.solana.com";
const ALL = ["a", "b", "c", "d", "e", "f", "g", "g3", "d2", "e2", "g4", "h", "i", "links"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- drawn cursor: headless Chromium paints none. Follows real mouse events; a coral ring on press. ------------------
const CURSOR_JS = `(() => {
  if (window.top !== window) return;
  let xy = [960, 540];
  try { const s = JSON.parse(sessionStorage.getItem("__recxy") || "null"); if (s) xy = s; } catch {}
  let el = null;
  const place = () => { if (el) el.style.transform = "translate(" + (xy[0] - 3) + "px," + (xy[1] - 2) + "px)"; };
  const ensure = () => {
    if (el && el.isConnected) return;
    el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;will-change:transform;";
    el.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26" style="display:block;filter:drop-shadow(0 1px 2px rgba(10,10,10,.35))"><path d="M3 2v19.5l5.4-5.1 3.7 8.1 3.4-1.5-3.6-8h7.4z" fill="#0A0A0A" stroke="#FFFAF0" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    (document.body || document.documentElement).appendChild(el);
    place();
  };
  addEventListener("mousemove", (e) => { xy = [e.clientX, e.clientY]; try { sessionStorage.setItem("__recxy", JSON.stringify(xy)); } catch {} ensure(); place(); }, { capture: true, passive: true });
  addEventListener("mousedown", (e) => {
    const r = document.createElement("div");
    r.style.cssText = "position:fixed;left:" + (e.clientX - 18) + "px;top:" + (e.clientY - 18) + "px;width:36px;height:36px;border-radius:50%;border:2px solid #FF7759;z-index:2147483646;pointer-events:none;transform:scale(.3);opacity:.9;transition:transform .45s cubic-bezier(.2,.7,.2,1),opacity .45s ease-out;";
    (document.body || document.documentElement).appendChild(r);
    requestAnimationFrame(() => requestAnimationFrame(() => { r.style.transform = "scale(1.4)"; r.style.opacity = "0"; }));
    setTimeout(() => r.remove(), 700);
  }, true);
  const boot = () => { ensure(); setInterval(ensure, 500); };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", boot); else boot();
})();`;

const cur = new WeakMap<Page, { x: number; y: number }>();
/** Eased move along a slight bow, ~0.3–0.9 s by distance. */
async function moveTo(page: Page, x: number, y: number) {
  const p = cur.get(page) ?? { x: 1500, y: 760 };
  const d = Math.hypot(x - p.x, y - p.y);
  if (d < 2) return;
  const ms = Math.min(900, 300 + d * 0.4);
  const steps = Math.max(10, Math.round(ms / 16));
  const bow = Math.min(50, d * 0.1) * (Math.random() < 0.5 ? -1 : 1);
  const [nx, ny] = [-(y - p.y) / d, (x - p.x) / d];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    const b = Math.sin(Math.PI * t) * bow;
    await page.mouse.move(p.x + (x - p.x) * e + nx * b, p.y + (y - p.y) * e + ny * b);
    await sleep(ms / steps / 2);
  }
  cur.set(page, { x, y });
}

/** Eased (sine in-out) scroll of the window to `to`, one step per frame. */
async function scrollToY(page: Page, to: number, ms = 900) {
  // A string, not a function: tsx wraps named inner functions in __name, which the page does not define.
  await page.evaluate(`new Promise((res) => {
    const y0 = window.scrollY, t0 = performance.now(), to = ${Math.round(to)}, ms = ${Math.round(ms)};
    const f = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      window.scrollTo({ top: y0 + (to - y0) * (1 - Math.cos(Math.PI * k)) / 2, behavior: "instant" });
      if (k < 1) requestAnimationFrame(f); else res();
    };
    requestAnimationFrame(f);
  })`);
}

/** Scrolls so `loc` sits at `frac` of the viewport height, unless it is already comfortably in view. */
async function reveal(page: Page, loc: Locator, frac = 0.3, force = false) {
  await loc.waitFor({ state: "visible", timeout: 30_000 });
  const box = await loc.boundingBox();
  if (!box) return;
  if (!force && box.y >= 90 && box.y + box.height <= VIEWPORT.height - 70) return;
  const [sy, max] = await page.evaluate(() => [window.scrollY, document.documentElement.scrollHeight - window.innerHeight]);
  const to = Math.max(0, Math.min(max, sy + box.y - VIEWPORT.height * frac));
  await scrollToY(page, to, 600 + Math.min(900, Math.abs(to - sy) * 0.5));
  await sleep(200);
}

async function click(page: Page, loc: Locator, hoverMs = 260) {
  await loc.waitFor({ state: "visible", timeout: 30_000 });
  await poll(() => loc.isEnabled(), (v) => v, 30_000);
  await reveal(page, loc);
  const box = (await loc.boundingBox())!;
  await moveTo(page, box.x + box.width * (0.42 + Math.random() * 0.16), box.y + box.height * (0.4 + Math.random() * 0.2));
  await sleep(hoverMs);
  await page.mouse.down();
  await sleep(80);
  await page.mouse.up();
}

/** Points at `loc` without clicking (draws the eye to a number). */
async function point(page: Page, loc: Locator, dx = 0.5, dy = 1.15) {
  await reveal(page, loc);
  const box = await loc.boundingBox();
  if (box) await moveTo(page, box.x + box.width * dx, box.y + box.height * dy);
}

// ---- records -----------------------------------------------------------------------------------------------------
type Mark = { t: number; label: string };
type Audio = { file: string; at: number; seconds: number; chars: number; text: string };
interface ShotRec {
  shot: string;
  file: string;
  mp4?: string;
  actor: string;
  what: string;
  in: number | null;
  out: number | null;
  duration?: number;
  marks: Mark[];
  numbers: Record<string, string>;
  signatures: Record<string, string>;
  audio: Audio[];
  notes: string[];
}
interface Clip {
  rec: ShotRec;
  t: () => number;
  mark: (label: string) => void;
  in: () => void;
  out: () => void;
  num: (k: string, v: string) => void;
  sig: (k: string, v: string) => void;
  note: (s: string) => void;
}

async function main() {
  const cfg = configFromEnv({ cluster: "devnet", outDir: path.join(ROOT, ".claude/media/raw") });
  const OUT = cfg.outDir;
  const want = (process.env.SHOTS ?? ALL.join(","))
    .split(",")
    .flatMap((s) => (s === "main" ? ["b", "c", "d", "e", "f", "g", "g3"] : s === "post" ? ["d2", "e2", "g4", "h", "i", "links"] : [s.trim()]))
    .filter(Boolean);
  for (const s of want) if (!ALL.includes(s)) throw new Error(`unknown shot ${s}`);

  const h = await Harness.launch(cfg);
  const program = getReadonlyProgram(h.connection);
  const merchantKey = loadKeypair(cfg, "merchant").publicKey;
  const [MERCHANT] = merchantPda(merchantKey, program.programId);
  const [PRODUCT] = productPda(MERCHANT, SKU, program.programId);
  const KEEPER = loadKeypair(cfg, "claim-keeper").publicKey;
  const BUYER1 = loadKeypair(cfg, "buyer1").publicKey;
  const BUYER2 = loadKeypair(cfg, "buyer2").publicKey;
  const MINT = (await fetchMerchant(program, MERCHANT))!.mint;
  const ex = (kind: "tx" | "address", id: string) => `${EXPLORER}/${kind}/${id}?cluster=${cfg.cluster}`;

  const stateFile = path.join(OUT, "state.json");
  const state: Record<string, string> = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : {};
  const save = () => fs.writeFileSync(stateFile, JSON.stringify(state, null, 2) + "\n");
  const shotsFile = path.join(OUT, "shots.json");
  const shots: ShotRec[] = fs.existsSync(shotsFile) ? JSON.parse(fs.readFileSync(shotsFile, "utf8")).shots : [];
  const glitches: string[] = [];
  const writeShots = () =>
    fs.writeFileSync(
      shotsFile,
      JSON.stringify({ base: cfg.baseUrl, cluster: cfg.cluster, program: program.programId.toBase58(), merchant: MERCHANT.toBase58(), product: PRODUCT.toBase58(), state, glitches, shots }, null, 2) + "\n",
    );
  const glitch = (s: string) => (glitches.push(s), h.note(`GLITCH ${s}`));

  // ---- chain reads ---------------------------------------------------------------------------------------------------
  const fmt = (b: bigint) => (Number(b) / 1e6).toFixed(2);
  async function chainStats(): Promise<string[]> {
    const acc = (await fetchMerchant(program, MERCHANT))!;
    const vault = await fetchVaultAmount(program, MERCHANT);
    const reserved = BigInt(acc.reserved.toString());
    return [fmt(vault), fmt(reserved), fmt(vault - reserved), fmt(BigInt(acc.totalPaid.toString()))];
  }
  const chainPrice = async () => fmt(BigInt((await fetchProduct(program, PRODUCT))!.price.toString()));
  const tokenUi = async (owner: PublicKey) =>
    (await h.connection.getTokenAccountBalance(getAssociatedTokenAddressSync(MINT, owner)).catch(() => null))?.value.uiAmountString ?? "none";
  const chainNow = async () => (await h.connection.getBlockTime(await h.connection.getSlot("confirmed")).catch(() => null)) ?? 0;
  async function untilChain(ts: number, why: string) {
    const left = ts - (await chainNow());
    if (left > 0) h.note(`  waiting ~${left} s of chain time: ${why}`);
    await poll(chainNow, (t) => t >= ts, (left + 90) * 1000, 2000);
  }
  const receipt = async (key: string) => toReceiptLike((await program.account.receipt.fetch(key, "confirmed"))!);

  // ---- UI reads ------------------------------------------------------------------------------------------------------
  const KEYS = ["Vault", "Reserved", "Available", "Total paid"];
  const statsOf = (page: Page) =>
    page.$$eval("[data-stat]", (els) =>
      Object.fromEntries(els.map((e) => [e.getAttribute("data-stat"), e.querySelector("p.num > span")?.textContent?.trim() ?? ""])),
    );
  /** Polls the dashboard for `want` (reloading once), checks the chain too; a mismatch is a glitch, not a stop. */
  async function expectStats(m: Actor, c: Clip | null, label: string, want: string[]) {
    const same = (s: Record<string, string>) => KEYS.every((k, i) => s[k] === want[i]);
    let got = await poll(() => statsOf(m.page), same, 30_000, 700);
    if (!same(got)) {
      h.note(`  dashboard ${label} not ${want.join("/")} after 30 s; reloading`);
      await m.page.reload({ waitUntil: "domcontentloaded" });
      got = await poll(() => statsOf(m.page), same, 30_000, 700);
    }
    const ui = KEYS.map((k) => got[k]);
    const chain = await chainStats().catch(() => ["?", "?", "?", "?"]);
    h.note(`  ${label}: UI ${ui.join(" / ")}; chain ${chain.join(" / ")}; expected ${want.join(" / ")}`);
    c?.num(label, ui.join(" / "));
    if (!same(got)) glitch(`dashboard ${label}: UI ${ui.join(" / ")}, expected ${want.join(" / ")}`);
    if (chain.join() !== want.join()) glitch(`chain ${label}: ${chain.join(" / ")}, expected ${want.join(" / ")}`);
  }
  const currentPrice = (page: Page) => page.locator('div:has(> p:text-is("Current price")) > p.num > span').first();
  async function expectPrice(m: Actor, want: string) {
    const got = await poll(async () => (await currentPrice(m.page).textContent())?.trim(), (v) => v === want, 30_000, 600);
    if (got !== want) glitch(`merchant price shows ${got}, expected ${want}`);
  }
  const statCard = (page: Page, k: string) => page.locator(`[data-stat="${k}"]`);

  // ---- processes -----------------------------------------------------------------------------------------------------
  const stamp = () => new Date().toISOString();
  function run(cmd: string, args: string[], logName: string): Promise<{ code: number; lines: string[] }> {
    return new Promise((resolve) => {
      const lines: string[] = [];
      const log = fs.createWriteStream(path.join(OUT, logName), { flags: "a" });
      log.write(`${stamp()} $ ${cmd} ${args.join(" ")}\n`);
      const p = spawn(cmd, args, { cwd: ROOT, env: process.env });
      const add = (b: Buffer) =>
        b.toString().split("\n").filter(Boolean).forEach((l) => {
          lines.push(l);
          log.write(`${stamp()} ${l}\n`);
          h.note(`  [${logName}] ${l.slice(0, 200)}`);
        });
      p.stdout.on("data", add);
      p.stderr.on("data", add);
      p.on("close", (code) => (log.end(), resolve({ code: code ?? 1, lines })));
    });
  }

  let keeper: ChildProcessWithoutNullStreams | null = null;
  const keeperOut: string[] = [];
  function startKeeper() {
    if (keeper) return;
    const log = fs.createWriteStream(path.join(OUT, "keeper.log"), { flags: "a" });
    log.write(`${stamp()} $ pnpm --filter web keeper --paused\n`);
    keeper = spawn("pnpm", ["--filter", "web", "keeper", "--paused"], { cwd: ROOT, env: process.env, detached: true });
    const add = (b: Buffer) =>
      b.toString().split("\n").filter(Boolean).forEach((l) => {
        keeperOut.push(l);
        log.write(`${stamp()} ${l}\n`);
        h.note(`  [keeper] ${l.slice(0, 220)}`);
      });
    keeper.stdout.on("data", add);
    keeper.stderr.on("data", add);
    keeper.on("close", () => log.end());
  }
  const keeperSaid = (re: RegExp, ms = 30_000) => poll(async () => keeperOut.some((l) => re.test(l)), (v) => v, ms, 300);
  const stopKeeper = () => {
    if (keeper?.pid) {
      try {
        process.kill(-keeper.pid, "SIGINT"); // the group: pnpm and its tsx child
      } catch {}
    }
    keeper = null;
  };
  for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => (stopKeeper(), process.exit(130)));

  // ---- actors ------------------------------------------------------------------------------------------------------
  const actors = new Map<string, Actor>();
  const connected = new Set<string>();
  const sigIndex = () => h.log.length;
  /** signAndSend signatures the wallet sent for `name` since log index `from`. */
  const sentSince = (name: string, from: number) =>
    h.log.slice(from).flatMap((l) => {
      const m = new RegExp(`\\[wallet ${name}\\] signAndSend (\\w+)`).exec(l);
      return m ? [m[1]] : [];
    });

  let ttsChars = 0;
  let active: { rec: ShotRec; t0: number } | null = null;
  async function actor(name: string, key: string | null): Promise<Actor> {
    if (actors.has(name)) return actors.get(name)!;
    const a = await h.actor(name, key);
    await a.context.addInitScript(CURSOR_JS);
    if (name === "merchant") {
      // Saves the ElevenLabs audio the page plays (a screencast has no sound) and caps the characters spent.
      await a.page.route("**/api/voice/speak", async (route) => {
        const text = String((route.request().postDataJSON() as { text?: string } | null)?.text ?? "");
        if (ttsChars + text.length > TTS_BUDGET) return route.abort();
        ttsChars += text.length;
        const res = await route.fetch();
        const body = await res.body();
        const at = active ? (Date.now() - active.t0) / 1000 : -1;
        if (res.ok() && (res.headers()["content-type"] ?? "").startsWith("audio/")) {
          const file = `tts-${active?.rec.shot ?? "x"}-${Date.now()}.mp3`;
          fs.writeFileSync(path.join(OUT, file), body);
          const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(OUT, file)]);
          const seconds = Number(probe.stdout.toString().trim()) || 0;
          active?.rec.audio.push({ file, at, seconds, chars: text.length, text });
          h.note(`  TTS ${text.length} chars, ${seconds.toFixed(1)} s -> ${file}`);
        } else glitch(`/api/voice/speak ${res.status()} ${res.headers()["content-type"]}`);
        await route.fulfill({ response: res, body });
      });
    }
    actors.set(name, a);
    return a;
  }
  async function connectMerchant(m: Actor) {
    if (connected.has(m.name)) return;
    await m.goto("/connect");
    await m.page.getByRole("button", { name: "Connect wallet & continue" }).click();
    await pickDemoWallet(m.page);
    await m.page.waitForURL("**/merchant", { timeout: 30_000 });
    connected.add(m.name);
  }
  async function connectBuyer(b: Actor) {
    if (connected.has(b.name)) return;
    await b.goto("/shop");
    const btn = b.page.locator(".wallet-adapter-button-trigger").first();
    await btn.waitFor({ timeout: 30_000 });
    const short = `${b.pubkey!.slice(0, 4)}..${b.pubkey!.slice(-4)}`;
    if (!(await btn.textContent())?.includes(short)) {
      await btn.click();
      await pickDemoWallet(b.page);
      await b.page.locator(".wallet-adapter-button-trigger", { hasText: short }).first().waitFor({ timeout: 20_000 });
    }
    connected.add(b.name);
  }
  /** Parks an actor off-camera so its page stops polling the public RPC (429s). */
  const park = async (a: Actor) => {
    await a.page.goto("about:blank").catch(() => {});
  };
  async function waitConnected(a: Actor) {
    const short = `${a.pubkey!.slice(0, 4)}..${a.pubkey!.slice(-4)}`;
    await a.page.locator(".wallet-adapter-button-trigger", { hasText: short }).first().waitFor({ timeout: 30_000 });
  }

  /** One clip: a screencast of `a`'s page while `fn` runs. Throws on failure after saving what it has. */
  async function clip(shot: string, a: Actor, what: string, fn: (c: Clip) => Promise<void>) {
    const file = `${shot}.webm`;
    const rec: ShotRec = { shot, file, actor: a.name, what, in: null, out: null, marks: [], numbers: {}, signatures: {}, audio: [], notes: [] };
    h.note(`CLIP ${shot} (${a.name}): ${what}`);
    fs.rmSync(path.join(OUT, file), { force: true });
    await a.page.screencast.start({ path: path.join(OUT, file), size: VIEWPORT, quality: 90, fps: 30 });
    const t0 = Date.now();
    const t = () => Math.round((Date.now() - t0) / 100) / 10;
    active = { rec, t0 };
    const c: Clip = {
      rec,
      t,
      mark: (label) => (rec.marks.push({ t: t(), label }), h.note(`  mark ${t()} s ${label}`)),
      in: () => {
        rec.in = t();
      },
      out: () => {
        rec.out = t();
      },
      num: (k, v) => {
        rec.numbers[k] = v;
      },
      sig: (k, v) => {
        rec.signatures[k] = v;
        h.note(`  sig ${k} ${v}`);
      },
      note: (s) => (rec.notes.push(s), h.note(`  ${s}`)),
    };
    try {
      await fn(c);
    } catch (e) {
      const msg = e instanceof Error ? e.message.split("\n")[0] : String(e);
      rec.notes.push(`FAIL: ${msg}`);
      glitch(`${shot} failed: ${msg}`);
      await a.page.screenshot({ path: path.join(OUT, `FAIL-${shot}.png`) }).catch(() => {});
      throw e;
    } finally {
      rec.in ??= 0;
      rec.out ??= t();
      await sleep(500);
      await a.page.screencast.stop().catch(() => {});
      rec.duration = t();
      active = null;
      const mp4 = `${shot}.mp4`;
      // H.264 30 fps CFR for the edit; the webm stays as the source.
      const enc = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(OUT, file), "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart", path.join(OUT, mp4)]);
      if (enc.status === 0) rec.mp4 = mp4;
      else glitch(`${shot}: ffmpeg ${enc.stderr.toString().slice(0, 200)}`);
      const i = shots.findIndex((s) => s.shot === shot);
      if (i >= 0) shots[i] = rec;
      else shots.push(rec);
      writeShots();
    }
  }

  // ---- shots -------------------------------------------------------------------------------------------------------
  async function shotA() {
    const b1 = await actor("buyer1", "buyer1");
    const p = b1.page;
    await clip("a1-landing", b1, "Landing page: hero, then a slow scroll through the sections", async (c) => {
      await b1.goto("/");
      await p.locator("h1").first().waitFor();
      await p.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await sleep(1500);
      c.in();
      await moveTo(p, 1250, 640);
      await sleep(1800);
      const height = await p.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      await scrollToY(p, height, 10_000);
      await sleep(1500);
      c.mark("scrolled");
      c.out();
    });
    await clip("a2-connect", b1, "/connect: pick I'm buying, connect the demo wallet, land on /shop", async (c) => {
      await b1.goto("/connect");
      const buying = p.getByRole("radio", { name: /I'm buying/ });
      await buying.waitFor({ timeout: 30_000 });
      await sleep(1200);
      c.in();
      await click(p, buying);
      await sleep(900);
      await click(p, p.getByRole("button", { name: "Connect wallet & continue" }));
      const pick = p.locator(".wallet-adapter-modal-list button", { hasText: "Demo wallet (devnet)" });
      await pick.waitFor({ timeout: 15_000 });
      await sleep(700);
      await click(p, pick);
      await p.waitForURL("**/shop", { timeout: 30_000 });
      c.mark("on /shop");
      await p.getByRole("button", { name: "Buy for 20.00 tUSDC" }).waitFor({ timeout: 30_000 });
      await sleep(2000);
      c.out();
    });
    connected.add("buyer1");
    await park(b1);
  }

  async function preflight() {
    const prod = (await fetchProduct(program, PRODUCT))!;
    const stats = await chainStats();
    const open = (await program.account.receipt.all([{ memcmp: { offset: 8, bytes: MERCHANT.toBase58() } }])).length;
    h.note(`preflight: price ${fmt(BigInt(prod.price.toString()))}, points ${prod.pointCount}, window ${prod.windowSecs}, stats ${stats.join(" / ")}, receipts ${open}`);
    const pristine = prod.price.toString() === "20000000" && prod.pointCount.toString() === "1" && stats.join() === "200.00,0.00,200.00,0.00";
    if (!pristine && process.env.FORCE !== "1") throw new Error("devnet demo state is not pristine (price 20, 1 point, 200/0/200/0); FORCE=1 to record anyway");
  }

  async function shotB() {
    await preflight();
    const m = await actor("merchant", "merchant");
    await connectMerchant(m);
    await park(m);
    const b2 = await actor("buyer2", "buyer2");
    await connectBuyer(b2);
    await park(b2);
    // demo:prep: buyer 1's 60 s receipt, then buyer 2's Claim Keeper receipt (600 s). Terminal output -> prep.log.
    h.note("RUN pnpm demo:prep --cluster devnet");
    state.prepStartedAt = stamp();
    const prep = await run("pnpm", ["demo:prep", "--cluster", cfg.cluster], "prep.log");
    if (prep.code !== 0) throw new Error(`demo:prep exited ${prep.code}`);
    const rs = prep.lines.flatMap((l) => /^\s*receipt\s+(\w{32,44})$/.exec(l)?.[1] ?? []);
    if (rs.length !== 2) throw new Error(`demo:prep printed ${rs.length} receipts`);
    [state.A, state.B] = rs;
    for (const l of prep.lines) {
      const s = /^\s*(set_terms\(2000, 60, true\)|buy buyer1|set_terms\(2000, 600, true\)|buy buyer2)\s+https:\/\/explorer\.solana\.com\/tx\/(\w+)/.exec(l);
      if (s) state[`prep ${s[1]}`] = s[2];
    }
    const A = await receipt(state.A);
    const B = await receipt(state.B);
    state.A_purchase = String(A.purchaseTs);
    state.A_deadline = String(A.deadlineTs);
    state.B_deadline = String(B.deadlineTs);
    state.prepDoneAt = stamp();
    save();
    startKeeper();
    await clip("b-merchant-after-prep", m, "Merchant dashboard after demo:prep: two receipts reserve 4.00 each", async (c) => {
      await m.goto("/merchant");
      await waitConnected(m);
      await expectStats(m, c, "after prep", ["200.00", "8.00", "192.00", "0.00"]);
      await sleep(800);
      c.in();
      await point(m.page, statCard(m.page, "Reserved"), 0.45, 0.62);
      await sleep(2200);
      const table = m.page.getByRole("table", { name: "Receipts" });
      await reveal(m.page, table, 0.25, true);
      await poll(() => table.locator("tbody tr").count(), (n) => n >= 2, 20_000);
      c.num("receipt rows", String(await table.locator("tbody tr").count()));
      await sleep(2200);
      await scrollToY(m.page, 0, 900);
      await sleep(800);
      c.out();
    });
    if (!(await keeperSaid(/\[paused\] sending nothing/, 30_000))) glitch("keeper did not report paused within 30 s");
  }

  async function shotC() {
    const b1 = await actor("buyer1", "buyer1");
    await connectBuyer(b1);
    const p = b1.page;
    let from = 0;
    await clip("c1-shop-buy", b1, "Buyer 1 buys CAMKIT-01 at 20.00 on /shop; the rebate is reserved on-chain", async (c) => {
      await b1.goto("/shop");
      await waitConnected(b1);
      const sw = p.getByRole("switch", { name: /Let Claim Keeper claim for me/ });
      await sw.waitFor({ state: "attached", timeout: 30_000 });
      if (await sw.isChecked()) await p.getByText("Let Claim Keeper claim for me").click();
      const buy = p.getByRole("button", { name: "Buy for 20.00 tUSDC" });
      await poll(() => buy.isEnabled(), (v) => v, 30_000);
      await sleep(1200);
      c.in();
      await moveTo(p, 760, 420);
      await sleep(900);
      from = sigIndex();
      await click(p, buy, 400);
      c.mark("buy clicked");
      await p.getByRole("status").filter({ hasText: "Bought. Your rebate is reserved on-chain." }).waitFor({ timeout: 45_000 });
      c.mark("bought");
      const sig = sentSince("buyer1", from)[0];
      if (sig) (c.sig("buy", sig), (state.buy = sig));
      await sleep(2500);
      c.out();
    });
    // The new receipt: buyer 1's newest open one that is not the 60 s receipt.
    const mine = await program.account.receipt.all([{ memcmp: { offset: 8, bytes: MERCHANT.toBase58() } }]);
    const C = mine
      .filter((r) => r.account.buyer.equals(BUYER1) && r.publicKey.toBase58() !== state.A)
      .sort((a, b) => b.account.purchaseTs.cmp(a.account.purchaseTs))[0];
    if (!C) throw new Error("no new buyer 1 receipt on chain");
    state.C = C.publicKey.toBase58();
    save();
    await park(b1);
    const m = await actor("merchant", "merchant");
    await clip("c2-merchant-after-buy", m, "Merchant dashboard: Reserved rises by 4.00 for the new receipt", async (c) => {
      await m.goto("/merchant");
      await waitConnected(m);
      await expectStats(m, c, "after the buy at 20", ["200.00", "12.00", "188.00", "0.00"]);
      await sleep(600);
      c.in();
      await point(m.page, statCard(m.page, "Reserved"), 0.45, 0.62);
      await sleep(2500);
      c.out();
    });
  }

  async function shotD() {
    const m = await actor("merchant", "merchant");
    await connectMerchant(m);
    startKeeper();
    // The cut must land after the 60 s receipt's window, so that receipt expires unpaid (as in qa.ts).
    await untilChain(Number(state.A_purchase) + 61, "the cut must land after the 60 s receipt's window");
    const p = m.page;
    await clip("d-voice-set-16", m, 'Voice console: typed "drop the price to 16", spoken confirmation card, Sign set_price, price history #1 = 16.00', async (c) => {
      if (!p.url().endsWith("/merchant")) await m.goto("/merchant");
      await waitConnected(m);
      await expectPrice(m, "20.00");
      await sleep(800);
      c.in();
      const box = p.locator("#voice-text");
      await reveal(p, box, 0.45, true);
      await click(p, box, 200);
      await sleep(300);
      await p.keyboard.type("drop the price to 16", { delay: 75 });
      await sleep(500);
      const intent = p.waitForResponse((r) => r.url().endsWith("/api/voice/intent"), { timeout: 45_000 });
      await click(p, p.getByRole("button", { name: "Send", exact: true }));
      c.mark("sent");
      const ir = await intent.catch(() => null);
      const card = p.locator('[aria-labelledby="voice-confirm"]');
      const ok = ir?.status() === 200 && (await card.getByText("Set the price to 16.00 tUSDC").waitFor({ timeout: 25_000 }).then(() => true, () => false));
      const from = sigIndex();
      if (ok) {
        c.mark("card");
        await poll(async () => (await card.textContent()) ?? "", (tx) => !tx.includes("Reading open receipts"), 20_000);
        c.num("card", (await card.locator("dl").innerText()).replace(/\s+/g, " "));
        await reveal(p, card, 0.2, true);
        await poll(async () => c.rec.audio.length, (n) => n > 0, 20_000);
        const a = c.rec.audio[0];
        // Let the spoken line finish before signing.
        if (a) await sleep(Math.max(0, (a.at + a.seconds) * 1000 - (Date.now() - active!.t0)) + 600);
        else glitch("no TTS audio for the voice card");
        await click(p, card.getByRole("button", { name: "Sign set_price" }), 400);
        c.mark("sign clicked");
        await p.getByText("Done. The price is now 16.00 tUSDC.").first().waitFor({ timeout: 45_000 });
        c.mark("done");
      } else {
        glitch(`voice intent failed (status ${ir?.status() ?? "none"}): fell back to the Set price to 16.00 button`);
        await scrollToY(p, 0, 800);
        await click(p, p.getByRole("button", { name: "Set price to 16.00" }), 400);
      }
      if ((await poll(chainPrice, (v) => v === "16.00", 30_000, 1000)) !== "16.00") throw new Error("price did not reach 16.00 on chain");
      const sig = sentSince("merchant", from)[0];
      if (sig) (c.sig("set_price 16", sig), (state.setPrice16 = sig));
      await sleep(1500);
      const hist = p.getByRole("table", { name: "Price history" });
      await reveal(p, hist, 0.2, true);
      const row1 = hist.locator("tbody tr", { hasText: "#1" }).first();
      // The table can stay stale when the public RPC answers 429 (seen 28 Nov: "1 point" after the cut).
      if (await shown(m, row1)) {
        await reveal(p, row1, 0.4, true);
        c.num("price history #1", ((await row1.innerText().catch(() => "")) || "").replace(/\s+/g, " "));
        await point(p, row1, 0.15, 0.5);
      } else glitch("price history did not show #1 after the cut (stale; see d2)");
      await sleep(2500);
      c.out();
    });
    save();
    if (!(await keeperSaid(new RegExp(`\\[paused\\] would claim 4\\.00 tUSDC for buyer ${BUYER2.toBase58()}`), 20_000)))
      glitch("paused keeper did not log the would-claim for buyer 2 after the cut");
    await park(m);
  }

  async function shotE() {
    const b1 = await actor("buyer1", "buyer1");
    await connectBuyer(b1);
    const p = b1.page;
    await clip("e1-claim", b1, "Buyer 1 claims 4.00 on /claim/<receipt>; Claim again is refused on-chain (NotOpen)", async (c) => {
      await b1.goto(`/claim/${state.C}`);
      const btn = p.getByRole("button", { name: "Claim 4.00 tUSDC" });
      await btn.waitFor({ timeout: 45_000 });
      await waitConnected(b1);
      await sleep(1000);
      c.in();
      await point(p, p.getByText("You're owed").first(), 0.5, 2.2);
      await sleep(1800);
      const before = await tokenUi(BUYER1);
      const from = sigIndex();
      await click(p, btn, 350);
      c.mark("claim clicked");
      // "Paid out" is also a detail label below, so wait for what only a settled receipt shows.
      const again = p.getByRole("button", { name: "Claim again" });
      await again.waitFor({ timeout: 45_000 });
      c.mark("paid out");
      const claimSig = sentSince("buyer1", from)[0];
      if (claimSig) (c.sig("claim 4", claimSig), (state.claim = claimSig));
      await sleep(3000);
      const after = await tokenUi(BUYER1);
      c.num("buyer1 tUSDC", `${before} -> ${after}`);
      if (Number(after) - Number(before) !== 4) glitch(`buyer1 tUSDC ${before} -> ${after}, expected +4`);
      await click(p, again, 350);
      c.mark("claim again clicked");
      const st = p.getByRole("status").filter({ hasText: /NotOpen|failed/ });
      await st.waitFor({ timeout: 45_000 });
      c.mark("refused");
      const text = (await st.innerText()).replace(/\s+/g, " ");
      c.num("claim again", text);
      if (!/NotOpen/.test(text)) glitch(`claim again status: ${text}`);
      // Sent by the page itself (signTransaction + skipPreflight), so the signature comes from its Explorer link.
      const href = await st.locator('a[href*="/tx/"]').first().getAttribute("href").catch(() => null);
      const failSig = href ? /\/tx\/(\w+)/.exec(href)?.[1] : undefined;
      if (failSig) (c.sig("claim again (NotOpen, site)", failSig), (state.claimAgainSite = failSig));
      await reveal(p, st, 0.4);
      await sleep(3000);
      c.out();
    });
    save();
    const stats = await chainStats();
    h.note(`  chain after claim 4: ${stats.join(" / ")}`);
    if (stats.join() !== "196.00,8.00,188.00,4.00") glitch(`chain after claim 4: ${stats.join(" / ")}, expected 196/8/188/4`);
    await park(b1);
  }

  async function shotF() {
    const m = await actor("merchant", "merchant");
    await connectMerchant(m);
    const p = m.page;
    await clip("f-restore-expire", m, "Merchant restores 20.00, then expires buyer 1's 60 s receipt: Reserved drops, the vault is unchanged", async (c) => {
      await m.goto("/merchant");
      await waitConnected(m);
      await expectStats(m, c, "after claim 4", ["196.00", "8.00", "188.00", "4.00"]);
      await expectPrice(m, "16.00");
      await sleep(800);
      c.in();
      let from = sigIndex();
      await click(p, p.getByRole("button", { name: "Set price to 20.00" }), 350);
      c.mark("restore clicked");
      if ((await poll(chainPrice, (v) => v === "20.00", 30_000, 1000)) !== "20.00") throw new Error("price did not reach 20.00 on chain");
      await expectPrice(m, "20.00");
      c.mark("restored");
      const sig20 = sentSince("merchant", from)[0];
      if (sig20) (c.sig("set_price 20", sig20), (state.setPrice20 = sig20));
      await sleep(1500);
      await untilChain(Number(state.A_deadline) + 31, "expire needs deadline + 30 s grace on the chain clock");
      const table = p.getByRole("table", { name: "Receipts" });
      const row = table.locator("tr", { has: p.getByRole("button", { name: "Expire", exact: true }) });
      await reveal(p, table, 0.2, true);
      await poll(() => row.count(), (n) => n >= 1, 30_000);
      if ((await row.count()) !== 1) glitch(`${await row.count()} expirable rows, expected 1`);
      await sleep(1200);
      from = sigIndex();
      await click(p, row.first().getByRole("button", { name: "Expire" }), 350);
      c.mark("expire clicked");
      const status = await poll(async () => (await receipt(state.A)).status, (s) => s === "expired", 30_000, 1000);
      if (status !== "expired") throw new Error(`receipt A is ${status}, not expired`);
      const sigX = sentSince("merchant", from)[0];
      if (sigX) (c.sig("expire", sigX), (state.expire = sigX));
      await sleep(1500);
      await scrollToY(p, 0, 900);
      await expectStats(m, c, "after expire", ["196.00", "4.00", "192.00", "4.00"]);
      c.mark("stats after expire");
      await point(p, statCard(p, "Reserved"), 0.45, 0.62);
      await sleep(1600);
      await point(p, statCard(p, "Vault"), 0.45, 0.62);
      await sleep(1800);
      c.out();
    });
    save();
    await park(m);
  }

  async function shotG() {
    const m = await actor("merchant", "merchant");
    await connectMerchant(m);
    startKeeper();
    const p = m.page;
    await clip("g1-agent", m, "/agent: Run now (live Firecrawl + Claude Haiku), proposal for the rival at 15.00, Read aloud, Approve signs set_price 15; Claim Keeper resumes and claims for buyer 2", async (c) => {
      await m.goto("/agent");
      await p.getByText("Merchant mode").waitFor({ timeout: 45_000 });
      await sleep(1500);
      c.in();
      const runNow = p.getByRole("button", { name: "Run now" });
      let body: { ok: boolean; runs: { action: string; url: string; decision: { reasons?: string[] }; evidence_hash?: string | null }[]; error?: string; evidenceBaseUrl?: string | null } | null = null;
      for (let attempt = 1; attempt <= 2 && !body?.ok; attempt++) {
        const res = p.waitForResponse((r) => r.url().endsWith("/api/agent/run-now"), { timeout: 100_000 });
        await click(p, runNow, 400);
        c.mark(`run now clicked (${attempt})`);
        const r = await res.catch(() => null);
        body = r ? await r.json().catch(() => null) : null;
        c.mark(`run now answered ${r?.status() ?? "none"}`);
        if (!body?.ok) glitch(`Run now attempt ${attempt}: ${r?.status() ?? "no response"} ${body?.error ?? ""}`);
      }
      if (!body?.ok) throw new Error("Run now failed twice");
      fs.writeFileSync(path.join(OUT, "run-now.json"), JSON.stringify(body, null, 2) + "\n");
      for (const run of body.runs) c.note(`run ${run.action} ${run.url.replace(cfg.baseUrl, "")}: ${(run.decision.reasons ?? []).join("; ").slice(0, 200)}`);
      const prop = body.runs.find((x) => x.action === "propose" && x.url.includes("/mock/rival"));
      if (!prop) throw new Error("no proposal for the rival listing");
      if (prop.evidence_hash && body.evidenceBaseUrl) state.runNowEvidence = `${body.evidenceBaseUrl}/${prop.evidence_hash}.json`;
      const sentence = p.getByText(/Cutting to 15\.00 costs 4\.00 tUSDC across 1 open receipt/).first();
      await sentence.waitFor({ timeout: 45_000 }).catch(() => glitch("proposal sentence 'Cutting to 15.00 costs 4.00 tUSDC across 1 open receipt' not shown"));
      c.num("proposal", ((await sentence.textContent().catch(() => "")) ?? "").trim());
      c.num("verdict", (await p.getByText("Same item").first().isVisible()) ? "Same item" : "missing");
      c.mark("proposal");
      await point(p, sentence, 0.6, 1.6);
      await sleep(2200);
      const n = c.rec.audio.length;
      await click(p, p.getByRole("button", { name: "Read aloud" }), 300);
      c.mark("read aloud clicked");
      await poll(async () => c.rec.audio.length, (k) => k > n, 25_000);
      const a = c.rec.audio[n];
      if (a) await sleep(Math.max(0, (a.at + a.seconds) * 1000 - (Date.now() - active!.t0)) + 500);
      else glitch("no TTS audio for Read aloud");
      const from = sigIndex();
      await click(p, p.getByRole("button", { name: "Approve: set price to 15.00" }), 400);
      c.mark("approve clicked");
      if ((await poll(chainPrice, (v) => v === "15.00", 40_000, 1000)) !== "15.00") throw new Error("price did not reach 15.00 on chain");
      c.mark("set_price 15 confirmed");
      const sig15 = sentSince("merchant", from)[0];
      if (sig15) (c.sig("set_price 15 (Approve)", sig15), (state.setPrice15 = sig15));
      // Resumed only now: buyer 2's receipt is already claimable since the cut to 16, so an earlier resume would claim
      // it before the proposal and the proposal would cost 0 across 0 receipts.
      keeper!.stdin.write("\n");
      c.mark("keeper resumed");
      if (!(await keeperSaid(new RegExp(`claimed 4\\.00 tUSDC for buyer ${BUYER2.toBase58()}`), 60_000))) throw new Error("keeper did not claim for buyer 2 within 60 s");
      c.mark("keeper claimed");
      const line = keeperOut.find((l) => l.startsWith("claimed "))!;
      state.keeperClaim = / sig (\w+)/.exec(line)![1];
      c.sig("keeper claim", state.keeperClaim);
      await p.getByText("The price is already 15.00.").waitFor({ timeout: 20_000 }).catch(() => glitch("proposal card did not switch to 'The price is already 15.00.'"));
      await sleep(2500);
      c.out();
    });
    save();
    // The keeper tx: signer = keeper, buyer 2's token account +4.
    const t = await poll(() => h.connection.getTransaction(state.keeperClaim, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }), (v) => !!v, 20_000, 1500);
    const keys = t!.transaction.message.getAccountKeys().staticAccountKeys.map((k) => k.toBase58());
    const ata = getAssociatedTokenAddressSync(MINT, BUYER2).toBase58();
    const pre = t!.meta!.preTokenBalances!.find((b) => keys[b.accountIndex] === ata)?.uiTokenAmount.uiAmountString;
    const post = t!.meta!.postTokenBalances!.find((b) => keys[b.accountIndex] === ata)?.uiTokenAmount.uiAmountString;
    h.note(`  keeper tx: fee payer ${keys[0]}, buyer2 ATA ${ata} ${pre} -> ${post}`);
    state.keeperFeePayer = keys[0];
    state.buyer2Ata = ata;
    state.buyer2Change = `${pre} -> ${post}`;
    if (keys[0] !== KEEPER.toBase58()) glitch(`keeper tx fee payer ${keys[0]}, expected ${KEEPER.toBase58()}`);
    if (Number(post) - Number(pre) !== 4) glitch(`buyer2 ATA ${pre} -> ${post}, expected +4`);
    save();
    await park(m);

    const b2 = await actor("buyer2", "buyer2");
    await connectBuyer(b2);
    await clip("g2-buyer2-receipts", b2, "Buyer 2 /receipts: the Claim Keeper receipt is paid 4.00 without buyer 2 doing anything", async (c) => {
      await b2.goto("/receipts");
      await waitConnected(b2);
      const row = b2.page.locator("main ul > li").first();
      await row.waitFor({ timeout: 45_000 });
      const paid = row.locator("dt:text-is('Paid out') + dd span.num").first();
      await poll(async () => (await paid.textContent().catch(() => ""))?.trim(), (v) => v === "4.00", 30_000, 800);
      c.num("paid out", ((await paid.textContent().catch(() => "")) ?? "").trim());
      c.num("row", (await row.innerText()).replace(/\s+/g, " ").slice(0, 300));
      await sleep(800);
      c.in();
      await point(b2.page, paid, 0.5, 1.6);
      await sleep(3000);
      c.out();
    });
    await park(b2);
    stopKeeper();
    await park(m);
  }

  /** Reloads once when an RPC-fed label (event history) has not rendered: the public RPC answers 429 under load. */
  async function shown(a: Actor, loc: Locator, ms = 20_000) {
    if (await loc.waitFor({ timeout: ms }).then(() => true, () => false)) return true;
    await a.page.reload({ waitUntil: "domcontentloaded" });
    return loc.waitFor({ timeout: ms + 10_000 }).then(() => true, () => false);
  }

  async function shotG3() {
    const m = await actor("merchant", "merchant");
    await connectMerchant(m);
    await clip("g3-merchant-final", m, "Merchant dashboard after the keeper claim: 192 / 0 / 192 / 8, receipts table says claimed by Claim Keeper", async (c) => {
      await m.goto("/merchant");
      await waitConnected(m);
      const kept = m.page.getByText("claimed by Claim Keeper").first();
      const ok = await shown(m, kept);
      await expectStats(m, c, "after the keeper claim", ["192.00", "0.00", "192.00", "8.00"]);
      await sleep(600);
      c.in();
      await point(m.page, statCard(m.page, "Total paid"), 0.45, 0.62);
      await sleep(2000);
      if (ok) {
        await reveal(m.page, kept, 0.45, true);
        await point(m.page, kept, 0.5, 1.4);
      } else {
        glitch("receipts table: no 'claimed by Claim Keeper' (its transaction history read failed)");
        await reveal(m.page, m.page.getByRole("table", { name: "Receipts" }), 0.25, true);
      }
      c.num("claimed by Claim Keeper label", ok ? "shown" : "missing");
      await sleep(2500);
      c.out();
    });
    await park(m);
  }

  async function shotD2() {
    const m = await actor("merchant", "merchant");
    await connectMerchant(m);
    await clip("d2-price-history", m, "Price history (permanent): #1 16.00 voice cut, #2 20.00 restore, #3 15.00 Approve", async (c) => {
      await m.goto("/merchant");
      await waitConnected(m);
      const hist = m.page.getByRole("table", { name: "Price history" });
      const rows = hist.locator("tbody tr");
      const want = Number((await fetchProduct(program, PRODUCT))!.pointCount.toString());
      if (!(await poll(() => rows.count(), (n) => n >= want, 20_000, 700)) || (await rows.count()) < want) {
        await m.page.reload({ waitUntil: "domcontentloaded" });
        await poll(() => rows.count(), (n) => n >= want, 30_000, 700);
      }
      const texts = (await rows.allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
      c.num("price history rows", texts.join(" | "));
      if (texts.length < want) glitch(`price history shows ${texts.length} of ${want} points`);
      await sleep(600);
      c.in();
      await reveal(m.page, hist, 0.2, true);
      for (const idx of ["#1", "#2", "#3"]) {
        const row = rows.filter({ hasText: idx }).first();
        if (await row.count()) {
          await point(m.page, row, 0.12, 0.5);
          await sleep(1800);
        }
      }
      await sleep(1200);
      c.out();
    });
    await park(m);
  }

  async function explorerClip(shot: string, what: string, url: string, body: (p: Page, c: Clip) => Promise<void>) {
    const v = await actor("viewer", null);
    await clip(shot, v, what, async (c) => {
      c.note(`url ${url}`);
      await v.page.goto(url, { waitUntil: "domcontentloaded" });
      await body(v.page, c);
    });
    await park(v);
  }

  async function shotE2() {
    if (!state.C) throw new Error("state.json has no receipt C: run shot e first");
    h.note("RUN pnpm demo:evidence --cluster devnet");
    const ev = await run("pnpm", ["demo:evidence", "--cluster", cfg.cluster], "evidence.log");
    const sig = ev.lines.map((l) => /^signature (\w+)/.exec(l)?.[1]).find(Boolean);
    if (ev.code !== 0 || !sig) throw new Error(`demo:evidence exited ${ev.code}`);
    state.notOpen = sig;
    save();
    await explorerClip("e2-explorer-notopen", "Solana Explorer: the refused second claim, program log Error Code: NotOpen", ex("tx", sig), async (p, c) => {
      const logLine = p.getByText(/Error Code: NotOpen/).first();
      await logLine.waitFor({ timeout: 60_000 });
      await sleep(1500);
      c.in();
      await moveTo(p, 900, 420);
      await sleep(1500);
      await reveal(p, logLine, 0.45, true);
      await point(p, logLine, 0.3, 1.5);
      c.mark("NotOpen visible");
      await sleep(3500);
      c.sig("failed second claim (NotOpen)", sig);
      c.out();
    });
  }

  async function shotG4() {
    if (!state.keeperClaim) throw new Error("state.json has no keeper claim: run shot g first");
    await explorerClip("g4-explorer-keeper-claim", "Solana Explorer: the Claim Keeper's claim. Signer and fee payer = keeper; buyer 2's token account +4", ex("tx", state.keeperClaim), async (p, c) => {
      await p.getByText(/Success/).first().waitFor({ timeout: 60_000 });
      await sleep(1500);
      c.in();
      c.sig("keeper claim", state.keeperClaim);
      await moveTo(p, 900, 420);
      await sleep(2000);
      const payer = p.getByText(KEEPER.toBase58()).first();
      if (await payer.count()) {
        await point(p, payer, 0.5, 1.3);
        c.mark("fee payer = keeper");
        await sleep(2500);
      }
      const inputs = p.getByText(/Accounts & SOL balance|Account Input\(s\)/).first();
      if (await inputs.count()) {
        await reveal(p, inputs, 0.12, true);
        c.mark("accounts (Fee Payer / Signer badges)");
        await sleep(3000);
      } else glitch("Explorer: no accounts section");
      // The section heading, not the "Tokens" tab above it (older Explorer builds call it Token Balances).
      const tok = p.getByText(/^Tokens$|^Token Balances$/).last();
      if (await tok.count()) {
        await reveal(p, tok, 0.12, true);
        c.mark("tokens: buyer 2 +4, vault -4");
        const owner = p.getByText(BUYER2.toBase58()).last();
        if (await owner.count()) await point(p, owner, 0.5, 1.4);
        await sleep(3500);
      } else {
        c.note("Explorer shows no token balances section; the transfer is in the logs");
        const logs = p.getByText(/Instruction: Transfer/).first();
        if (await logs.count()) (await reveal(p, logs, 0.4, true), c.mark("logs: Transfer"), await sleep(3000));
      }
      c.out();
    });
  }

  async function shotH() {
    const b2 = await actor("buyer2", "buyer2");
    const p = b2.page;
    await clip("h-shop-qr-pollar", b2, "/shop: the Solana Pay QR (transaction request), then the Pay with Pollar login modal (no sign-in)", async (c) => {
      await b2.goto("/shop");
      const qr = p.getByAltText(/Solana Pay QR code/);
      await qr.waitFor({ timeout: 45_000 });
      c.num("QR link", (await p.getByRole("link", { name: /Open in wallet/ }).getAttribute("href")) ?? "");
      await sleep(1200);
      c.in();
      await reveal(p, qr, 0.25, true);
      await point(p, qr, 0.5, 1.08);
      c.mark("QR");
      await sleep(2800);
      await click(p, p.getByRole("button", { name: /Pay with Pollar/ }), 350);
      c.mark("pollar clicked");
      const modal = p.getByText("Log in or sign up").first();
      await modal.waitFor({ timeout: 20_000 }).then(() => c.mark("pollar modal"), () => glitch("Pollar modal did not open"));
      await sleep(5000);
      await p.keyboard.press("Escape");
      await sleep(1000);
      c.out();
    });
    await park(b2);
  }

  async function shotI() {
    await explorerClip("i-explorer-program", "Solana Explorer: the Axios program on devnet", ex("address", program.programId.toBase58()), async (p, c) => {
      await p.getByText(/Program Account|Executable/).first().waitFor({ timeout: 60_000 }).catch(() => glitch("Explorer program page: no Program Account / Executable text"));
      await sleep(2000);
      c.in();
      await moveTo(p, 760, 330);
      await sleep(2500);
      await scrollToY(p, 520, 1400);
      await sleep(3000);
      c.out();
    });
  }

  async function links() {
    h.note("RUN pnpm demo:evidence --cluster devnet --links");
    const r = await run("pnpm", ["demo:evidence", "--cluster", cfg.cluster, "--links"], "links.log");
    for (const l of r.lines) {
      const m = /^- (.+): (https:\S+|missing)$/.exec(l);
      if (m) state[`link ${m[1]}`] = m[2];
    }
    save();
    if (r.lines.some((l) => / missing$/.test(l))) glitch("demo:evidence --links reports a missing step");
  }

  const STEPS: Record<string, () => Promise<void>> = { a: shotA, b: shotB, c: shotC, d: shotD, e: shotE, f: shotF, g: shotG, g3: shotG3, d2: shotD2, e2: shotE2, g4: shotG4, h: shotH, i: shotI, links };
  try {
    for (const s of ALL.filter((x) => want.includes(x))) {
      h.note(`STEP ${s}`);
      await STEPS[s]();
      writeShots();
    }
  } finally {
    stopKeeper();
    writeShots();
    fs.writeFileSync(path.join(OUT, "record.log"), h.log.join("\n") + "\n", { flag: "a" });
    const errors = Object.fromEntries([...actors.values()].map((a) => [a.name, [...new Set(a.errors)]]));
    fs.writeFileSync(path.join(OUT, "console-errors.json"), JSON.stringify(errors, null, 2) + "\n");
    console.log(`\nTTS chars ${ttsChars}; glitches ${glitches.length}`);
    for (const g of glitches) console.log(`  ${g}`);
    await h.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
