// Shared Playwright harness: one Chromium, one context per actor (merchant / buyer1 / buyer2), console capture,
// numbered screenshots, optional video. Config comes from env so the same scripts run on localnet and devnet.
//   BASE_URL   site under test            (default http://127.0.0.1:3000)
//   RPC_URL    RPC the wallet sends to    (default: localnet 127.0.0.1:8899, devnet api.devnet.solana.com)
//   CLUSTER    localnet | devnet          (default devnet)
//   KEYS_DIR   actor keypairs <name>.json (default .keys at the repo root; read at runtime, never logged)
//   OUT_DIR    screenshots, videos, logs  (default .claude/qa/<cluster>)
//   VIDEO=1    record one 1920x1080 video per actor context
//   HEADLESS=0 show the browser window
//   GPU=1      render with the machine's GPU (60 fps screencasts); the default SwiftShader draws the landing's WebGL at ~5 fps
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { Connection, Keypair } from "@solana/web3.js";
import { attachWallet, WALLET_NAME } from "./wallet";

export const ROOT = path.resolve(__dirname, "../..");
export const VIEWPORT = { width: 1920, height: 1080 };

export type Cluster = "localnet" | "devnet";
export interface Config {
  baseUrl: string;
  rpcUrl: string;
  cluster: Cluster;
  keysDir: string;
  outDir: string;
  video: boolean;
  headless: boolean;
  gpu: boolean;
  chains: string[];
}

export function configFromEnv(defaults: Partial<Config> = {}): Config {
  const e = process.env;
  const cluster = (e.CLUSTER ?? defaults.cluster ?? "devnet") as Cluster;
  if (cluster !== "localnet" && cluster !== "devnet") throw new Error(`CLUSTER must be localnet or devnet, got ${cluster}`);
  return {
    baseUrl: (e.BASE_URL ?? defaults.baseUrl ?? "http://127.0.0.1:3000").replace(/\/+$/, ""),
    rpcUrl: e.RPC_URL ?? defaults.rpcUrl ?? (cluster === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com"),
    cluster,
    keysDir: e.KEYS_DIR ?? defaults.keysDir ?? path.join(ROOT, ".keys"),
    outDir: e.OUT_DIR ?? defaults.outDir ?? path.join(ROOT, ".claude/qa", cluster),
    video: e.VIDEO === "1" || (defaults.video ?? false),
    headless: e.HEADLESS !== "0" && (defaults.headless ?? true),
    gpu: e.GPU === "1" || (defaults.gpu ?? false),
    // The wallet adapter maps a localhost RPC to solana:localnet and refuses a chain the account lacks.
    chains: cluster === "localnet" ? ["solana:devnet", "solana:localnet"] : ["solana:devnet"],
  };
}

export function loadKeypair(cfg: Config, name: string): Keypair {
  const file = path.join(cfg.keysDir, `${name}.json`);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
}

export interface Actor {
  name: string;
  context: BrowserContext;
  page: Page;
  pubkey: string | null;
  /** console.error, uncaught page errors and same-origin 5xx, tagged with the URL they happened on. */
  errors: string[];
  goto(p: string): Promise<void>;
  shot(label: string): Promise<string>;
}

export class Harness {
  private seq = 0;
  readonly actors: Actor[] = [];
  readonly log: string[] = [];
  private constructor(readonly cfg: Config, readonly browser: Browser, readonly connection: Connection) {}

  static async launch(cfg: Config): Promise<Harness> {
    fs.mkdirSync(cfg.outDir, { recursive: true });
    const browser = await chromium.launch({
      headless: cfg.headless,
      // Audio from /api/voice/speak plays without a gesture; WebGL for the landing scene in headless.
      args: [
        "--autoplay-policy=no-user-gesture-required",
        ...(cfg.gpu ? ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl"] : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]),
      ],
    });
    return new Harness(cfg, browser, new Connection(cfg.rpcUrl, "confirmed"));
  }

  note(line: string) {
    const l = `${new Date().toISOString().slice(11, 19)} ${line}`;
    this.log.push(l);
    console.log(l);
  }

  /** `keyName` null = no wallet (dry runs, logged-out views). */
  async actor(name: string, keyName: string | null): Promise<Actor> {
    const { cfg } = this;
    const context = await this.browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      ...(cfg.video ? { recordVideo: { dir: path.join(cfg.outDir, "video", name), size: VIEWPORT } } : {}),
    });
    let pubkey: string | null = null;
    if (keyName) {
      const keypair = loadKeypair(cfg, keyName);
      pubkey = keypair.publicKey.toBase58();
      await attachWallet(context, {
        keypair,
        connection: this.connection,
        origin: new URL(cfg.baseUrl).origin,
        chains: cfg.chains,
        onOp: (op, detail) => this.note(`[wallet ${name}] ${op}${detail ? ` ${detail}` : ""}`),
      });
    }
    const page = await context.newPage();
    const errors: string[] = [];
    const where = () => page.url().replace(cfg.baseUrl, "");
    page.on("console", (m) => m.type() === "error" && errors.push(`${where()} console: ${m.text().slice(0, 400)}`));
    page.on("pageerror", (e) => errors.push(`${where()} pageerror: ${e.message.slice(0, 400)}`));
    page.on("response", (r) => {
      if (r.status() >= 500 && r.url().startsWith(cfg.baseUrl)) errors.push(`${where()} HTTP ${r.status()} ${r.url().replace(cfg.baseUrl, "")}`);
    });
    const actor: Actor = {
      name,
      context,
      page,
      pubkey,
      errors,
      goto: async (p) => {
        await page.goto(cfg.baseUrl + p, { waitUntil: "domcontentloaded" });
      },
      shot: async (label) => {
        const file = path.join(cfg.outDir, `${String(++this.seq).padStart(2, "0")}-${name}-${label.replace(/[^a-z0-9]+/gi, "-")}.png`);
        await page.screenshot({ path: file });
        return file;
      },
    };
    this.actors.push(actor);
    return actor;
  }

  async close() {
    for (const a of this.actors) await a.context.close().catch(() => {});
    await this.browser.close().catch(() => {});
  }
}

/** Opens the wallet-adapter modal's entry for the demo wallet. Call after something opened the modal. */
export async function pickDemoWallet(page: Page) {
  await page.locator(".wallet-adapter-modal-list button", { hasText: WALLET_NAME }).click({ timeout: 15_000 });
}

/** Connects through the header WalletMultiButton (app pages). No-op when already connected. */
export async function connectFromHeader(page: Page, pubkey: string) {
  const btn = page.locator(".wallet-adapter-button-trigger").first();
  await btn.waitFor({ timeout: 20_000 });
  const short = `${pubkey.slice(0, 4)}..${pubkey.slice(-4)}`;
  if ((await btn.textContent())?.includes(short)) return;
  await btn.click();
  await pickDemoWallet(page);
  await page.locator(".wallet-adapter-button-trigger", { hasText: short }).first().waitFor({ timeout: 15_000 });
}

/** Polls `read` until `ok` or the timeout; returns the last value. */
export async function poll<T>(read: () => Promise<T>, ok: (v: T) => boolean, timeoutMs = 20_000, everyMs = 500): Promise<T> {
  const end = Date.now() + timeoutMs;
  let v = await read();
  while (!ok(v) && Date.now() < end) {
    await new Promise((r) => setTimeout(r, everyMs));
    v = await read();
  }
  return v;
}
