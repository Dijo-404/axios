// Browser side of the voice routes: one signed session per page session, shared by the panel and ReadAloud.
import bs58 from "bs58";
import type { PublicKey } from "@solana/web3.js";
import { CLIENT_SESSION_SECS, sessionMessage, type VoiceSession } from "./session";

type Signer = { publicKey: PublicKey | null; signMessage?: (message: Uint8Array) => Promise<Uint8Array> };

// Module state: survives client-side navigation, gone on reload.
let cached: (VoiceSession & { key: string; expires: number }) | null = null;

/** The cached session for this wallet, or a new one (one wallet prompt). null when the wallet cannot sign messages. */
export async function voiceSession(wallet: Signer): Promise<VoiceSession | null> {
  if (!wallet.publicKey || !wallet.signMessage) return null;
  const key = wallet.publicKey.toBase58();
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.key === key && cached.expires - now > 30) return cached;
  const expires = now + CLIENT_SESSION_SECS;
  const message = sessionMessage(key, expires);
  const signature = bs58.encode(await wallet.signMessage(new TextEncoder().encode(message)));
  cached = { key, expires, message, signature };
  return cached;
}

export type VoiceError = { status: number; error: string };

/** POST JSON with the session. A 401 drops the cached session so the next call signs again. */
export async function voicePost(path: string, session: VoiceSession | null, body: object): Promise<Response> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, session }),
  });
  if (res.status === 401) cached = null;
  return res;
}

export async function errorOf(res: Response): Promise<VoiceError> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return { status: res.status, error: body?.error ?? `HTTP ${res.status}` };
}

let playing: HTMLAudioElement | null = null;

/** Speaks `text` with ElevenLabs through /api/voice/speak. Resolves with the error when there is no audio (503: no key). */
export async function speak(text: string, session: VoiceSession | null): Promise<VoiceError | null> {
  const res = await voicePost("/api/voice/speak", session, { text });
  if (!res.ok || !res.headers.get("content-type")?.startsWith("audio/")) return errorOf(res);
  const url = URL.createObjectURL(await res.blob());
  playing?.pause(); // one voice at a time
  const audio = (playing = new Audio(url));
  audio.addEventListener("ended", () => URL.revokeObjectURL(url), { once: true });
  await audio.play().catch(() => URL.revokeObjectURL(url)); // autoplay blocked: the text is on screen anyway
  return null;
}
