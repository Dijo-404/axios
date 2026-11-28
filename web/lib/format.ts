import type { PublicKey } from "@solana/web3.js";

// tUSDC has 6 decimals: 20 tUSDC = 20_000_000 base units. BigInt() instead of
// literals because tsconfig targets ES2017.
const DECIMALS = 6;
const BASE = BigInt(10 ** DECIMALS);
const CENT = BigInt(10 ** (DECIMALS - 2));
const ZERO = BigInt(0);

/** Base units to exactly 2 decimals, truncated (never rounds up past what the vault pays). */
export function formatTusdc(base: bigint): string {
  const abs = base < ZERO ? -base : base;
  const cents = ((abs % BASE) / CENT).toString().padStart(2, "0");
  return `${base < ZERO ? "-" : ""}${abs / BASE}.${cents}`;
}

/** "16.5" to 16_500_000n. Throws on negative, non-numeric or more than 6 decimals. */
export function parseTusdc(s: string): bigint {
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s.trim());
  if (!m || (!m[1] && !m[2]) || (m[2] ?? "").length > DECIMALS) {
    throw new Error(`Invalid tUSDC amount: "${s}"`);
  }
  return BigInt(m[1] || "0") * BASE + BigInt((m[2] ?? "").padEnd(DECIMALS, "0"));
}

/** "AbCd…WxYz" */
export function shortKey(key: PublicKey | string, n = 4): string {
  const s = typeof key === "string" ? key : key.toBase58();
  return s.length <= 2 * n + 1 ? s : `${s.slice(0, n)}…${s.slice(-n)}`;
}

/** "m:ss" below 1 h, "h:mm:ss" from 1 h, "0:00" when secs <= 0. */
export function formatCountdown(secs: number): string {
  if (!(secs > 0)) return "0:00";
  const t = Math.floor(secs);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
