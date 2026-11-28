// Voice session: the merchant signs one plain-text message per page session, and every /api/voice/* route checks it.
// Shared by the browser (builds the message) and the server (verifies it). No server-only imports.
import bs58 from "bs58";
import nacl from "tweetnacl";
import type { PublicKey } from "@solana/web3.js";

/** Longest session the server accepts, from now to `expires`. */
export const MAX_SESSION_SECS = 15 * 60;
/** What the browser asks for: a minute under the cap, so a client clock a little ahead still passes. */
export const CLIENT_SESSION_SECS = MAX_SESSION_SECS - 60;

export type VoiceSession = { message: string; signature: string };

const MESSAGE = /^Axios voice session\nmerchant:([1-9A-HJ-NP-Za-km-z]{32,44})\nexpires:(\d{1,12})$/;

export function sessionMessage(authority: string, expires: number): string {
  return `Axios voice session\nmerchant:${authority}\nexpires:${expires}`;
}

type Fail = { ok: false; error: string };

/** The checks that need no authority (shape, format, expiry, 64-byte signature), so a route can reject before any RPC read. Never throws. */
export function precheckSession(
  session: unknown,
  nowSecs: number,
): { ok: true; merchant: string; message: string; sig: Uint8Array } | Fail {
  const { message, signature } = (session ?? {}) as Partial<Record<keyof VoiceSession, unknown>>;
  if (typeof message !== "string" || typeof signature !== "string") return { ok: false, error: "no voice session" };
  const m = MESSAGE.exec(message);
  if (!m) return { ok: false, error: "voice session message is malformed" };
  const expires = Number(m[2]);
  if (expires <= nowSecs) return { ok: false, error: "voice session expired: sign again" };
  if (expires - nowSecs > MAX_SESSION_SECS) return { ok: false, error: "voice session is longer than 15 minutes" };
  let sig: Uint8Array;
  try {
    sig = bs58.decode(signature);
  } catch {
    return { ok: false, error: "invalid signature" };
  }
  if (sig.length !== 64) return { ok: false, error: "signature must be 64 bytes" };
  return { ok: true, merchant: m[1], message, sig };
}

/**
 * Full check: precheckSession, the message names `authority`, and `authority` signed it (raw UTF-8, ed25519).
 * `authority` must come from the chain, never from the request. Never throws.
 */
export function verifySession(session: unknown, authority: PublicKey, nowSecs: number): { ok: true } | Fail {
  const pre = precheckSession(session, nowSecs);
  if (!pre.ok) return pre;
  if (pre.merchant !== authority.toBase58()) return { ok: false, error: "voice session is for another merchant" };
  try {
    if (!nacl.sign.detached.verify(new TextEncoder().encode(pre.message), pre.sig, authority.toBytes())) {
      return { ok: false, error: "voice session is not signed by the merchant authority" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "invalid signature" };
  }
}
