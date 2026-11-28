// Wallet Standard test wallet for Playwright. The page gets only a name, an icon and a chain list;
// every signature is made in Node through an exposed binding, so no secret reaches the page, a URL, a log or a video.
import { createPrivateKey, sign } from "node:crypto";
import bs58 from "bs58";
import { Connection, Keypair, VersionedTransaction, type SendOptions } from "@solana/web3.js";
import type { BrowserContext } from "playwright";

export const WALLET_NAME = "Demo wallet (devnet)";
const BINDING = "__demoWallet";
// Neutral mark: a dark disc with a white check. Not any wallet brand.
const ICON = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#1c1b19"/><path d="M9 16.5l4.5 4.5L23 11.5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
).toString("base64")}`;

export type WalletOp =
  | { op: "connect" }
  | { op: "signTransaction"; tx: number[] }
  | { op: "signAndSend"; tx: number[]; options?: SendOptions }
  | { op: "signMessage"; message: number[] };

/** Page-side Wallet Standard registration. Plain JS string: runs before any app script, top frame only. */
export function walletInitScript(chains: string[]): string {
  return `(() => {
  if (window.top !== window) return;
  const NAME = ${JSON.stringify(WALLET_NAME)}, ICON = ${JSON.stringify(ICON)}, CHAINS = ${JSON.stringify(chains)};
  const FEATURES = ["solana:signAndSendTransaction", "solana:signTransaction", "solana:signMessage"];
  const call = (req) => window[${JSON.stringify(BINDING)}](req);
  const bytes = (a) => new Uint8Array(a);
  const listeners = new Set();
  let accounts = [];
  const emit = () => listeners.forEach((l) => l({ accounts }));
  const wallet = {
    version: "1.0.0", name: NAME, icon: ICON, chains: CHAINS,
    get accounts() { return accounts; },
    features: {
      "standard:connect": { version: "1.0.0", connect: async () => {
        if (!accounts.length) {
          const a = await call({ op: "connect" });
          accounts = [Object.freeze({ address: a.address, publicKey: bytes(a.publicKey), chains: CHAINS, features: FEATURES, label: NAME })];
          emit();
        }
        return { accounts };
      } },
      "standard:disconnect": { version: "1.0.0", disconnect: async () => { accounts = []; emit(); } },
      "standard:events": { version: "1.0.0", on: (event, l) => { if (event !== "change") return () => {}; listeners.add(l); return () => listeners.delete(l); } },
      "solana:signTransaction": { version: "1.0.0", supportedTransactionVersions: ["legacy", 0],
        signTransaction: (...inputs) => Promise.all(inputs.map(async (i) => ({ signedTransaction: bytes(await call({ op: "signTransaction", tx: Array.from(i.transaction) })) }))) },
      "solana:signAndSendTransaction": { version: "1.0.0", supportedTransactionVersions: ["legacy", 0],
        signAndSendTransaction: (...inputs) => Promise.all(inputs.map(async (i) => ({ signature: bytes(await call({ op: "signAndSend", tx: Array.from(i.transaction), options: i.options })) }))) },
      "solana:signMessage": { version: "1.0.0",
        signMessage: (...inputs) => Promise.all(inputs.map(async (i) => ({ signedMessage: i.message, signature: bytes(await call({ op: "signMessage", message: Array.from(i.message) })) }))) },
    },
  };
  const callback = ({ register }) => register(wallet);
  try { window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: callback })); } catch {}
  try { window.addEventListener("wallet-standard:app-ready", ({ detail }) => callback(detail)); } catch {}
})();`;
}

// PKCS#8 DER prefix for a raw 32-byte Ed25519 seed (RFC 8410).
const ED25519_PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");
const edKey = (kp: Keypair) => createPrivateKey({ key: Buffer.concat([ED25519_PKCS8, kp.secretKey.subarray(0, 32)]), format: "der", type: "pkcs8" });

/** Signs `tx` (legacy or v0 wire bytes) with `kp` in the slot the message assigns it. */
export function signWire(tx: Uint8Array, kp: Keypair): Uint8Array {
  const v = VersionedTransaction.deserialize(tx);
  v.sign([kp]);
  return v.serialize();
}

/**
 * Installs the wallet in `context`: init script + Node binding. Requests from any origin but `origin` are refused,
 * so a third-party frame or redirect cannot get a signature. `onOp` gets the op name and the tx signature, never key material.
 */
export async function attachWallet(
  context: BrowserContext,
  opts: { keypair: Keypair; connection: Connection; origin: string; chains: string[]; onOp?: (op: string, detail?: string) => void },
): Promise<void> {
  const { keypair, connection, origin } = opts;
  await context.exposeBinding(BINDING, async ({ frame }, req: WalletOp) => {
    const from = new URL(frame.url()).origin;
    if (from !== origin) throw new Error(`demo wallet: refusing ${req.op} from ${from}`);
    switch (req.op) {
      case "connect":
        opts.onOp?.("connect", keypair.publicKey.toBase58());
        return { address: keypair.publicKey.toBase58(), publicKey: Array.from(keypair.publicKey.toBytes()) };
      case "signTransaction":
        opts.onOp?.("signTransaction");
        return Array.from(signWire(Uint8Array.from(req.tx), keypair));
      case "signAndSend": {
        const signed = signWire(Uint8Array.from(req.tx), keypair);
        const sig = await connection.sendRawTransaction(signed, req.options);
        opts.onOp?.("signAndSend", sig);
        return Array.from(bs58.decode(sig));
      }
      case "signMessage":
        opts.onOp?.("signMessage", new TextDecoder().decode(Uint8Array.from(req.message)).split("\n")[0]);
        return Array.from(sign(null, Uint8Array.from(req.message), edKey(keypair)));
      default:
        throw new Error(`demo wallet: unknown op ${(req as { op: string }).op}`);
    }
  });
  await context.addInitScript(walletInitScript(opts.chains));
}
