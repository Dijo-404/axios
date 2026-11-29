// Pure helpers for the merchant dashboard. Relative imports so vitest resolves them.
import type { AxiosEvent } from "../../lib/events";
import { parseTusdc } from "../../lib/format";

// shortcut: BigInt(...) not literals because web/tsconfig.json targets ES2017 (TS2737).
const BASE = BigInt(1_000_000);
const ZERO = BigInt(0);

/** Exact base units as input text ("196", "3.333333"); formatTusdc truncates to 2 decimals, so Max would not be exact. */
export function toAmountInput(base: bigint): string {
  const frac = (base % BASE).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${base / BASE}.${frac}` : `${base / BASE}`;
}

/** parseTusdc, or null for empty/invalid text. */
export function tryParseTusdc(s: string): bigint | null {
  try {
    return parseTusdc(s);
  } catch {
    return null;
  }
}

/** A positive amount, or null. */
export function positiveAmount(s: string): bigint | null {
  const v = tryParseTusdc(s);
  return v !== null && v > ZERO ? v : null;
}

/** null for an all-zero hash (Store points), else lowercase hex. */
export function evidenceHex(evidence: number[]): string | null {
  if (evidence.every((b) => b === 0)) return null;
  return evidence.map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Which decoded field holds the headline amount and the acting signer, per event (IDL names, camelCase).
const EVENT_FIELDS: Record<string, { amount?: string; signer: string }> = {
  ProductListed: { amount: "price", signer: "authority" },
  PriceSet: { amount: "newPrice", signer: "authority" },
  PriceAttested: { amount: "observed", signer: "agent" },
  ReceiptIssued: { amount: "pricePaid", signer: "buyer" },
  RebateClaimed: { amount: "payout", signer: "signer" },
  ReceiptExpired: { amount: "released", signer: "cranker" },
  ReceiptClosed: { signer: "closer" },
  DelegateSet: { signer: "buyer" },
  AgentGranted: { signer: "authority" },
  AgentUpdated: { signer: "authority" },
};

export function summarizeEvent(ev: AxiosEvent): { amount: bigint | null; signer: string | null } {
  const f = EVENT_FIELDS[ev.name];
  const amount = f?.amount ? ev.data?.[f.amount] : undefined;
  const signer = f ? ev.data?.[f.signer] : undefined;
  return {
    amount: amount == null ? null : BigInt(amount.toString()),
    signer: signer == null ? null : signer.toString(),
  };
}

/** receipt (base58) to the signer of its newest RebateClaimed. `history` must be newest first, as fetchHistory returns it. */
export function lastClaimSigners(history: AxiosEvent[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const ev of history) {
    if (ev.name !== "RebateClaimed") continue;
    const receipt = ev.data.receipt.toString();
    if (!out.has(receipt)) out.set(receipt, ev.data.signer.toString());
  }
  return out;
}

export type Role = "Claim Keeper" | "merchant" | "buyer";

/** First role whose key equals `key`, in the order given. */
export function roleOf(key: string, roles: [Role, string | null | undefined][]): Role | null {
  return roles.find(([, k]) => k === key)?.[0] ?? null;
}

/** Percent text to bps (0..=10000), or null. */
export function cutBps(s: string): number | null {
  const v = Number(s);
  if (!s.trim() || !Number.isFinite(v) || v < 0 || v > 100) return null;
  return Math.round(v * 100);
}
