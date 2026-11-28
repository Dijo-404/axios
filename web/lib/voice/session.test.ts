import { describe, expect, it } from "vitest";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { Keypair } from "@solana/web3.js";
import { MAX_SESSION_SECS, precheckSession, sessionMessage, verifySession } from "./session";

const NOW = 1_800_000_000;
const merchant = Keypair.generate();
const other = Keypair.generate();

const sign = (message: string, kp: Keypair) =>
  bs58.encode(nacl.sign.detached(new TextEncoder().encode(message), kp.secretKey));
const session = (opts: { names?: Keypair; signer?: Keypair; expires?: number } = {}) => {
  const message = sessionMessage((opts.names ?? merchant).publicKey.toBase58(), opts.expires ?? NOW + 600);
  return { message, signature: sign(message, opts.signer ?? opts.names ?? merchant) };
};

describe("verifySession", () => {
  it("accepts a session signed by the on-chain authority", () => {
    expect(verifySession(session(), merchant.publicKey, NOW)).toEqual({ ok: true });
    expect(verifySession(session({ expires: NOW + MAX_SESSION_SECS }), merchant.publicKey, NOW).ok).toBe(true);
  });

  it("rejects an expired session, and one longer than 15 minutes", () => {
    expect(verifySession(session({ expires: NOW - 1 }), merchant.publicKey, NOW)).toMatchObject({ ok: false, error: /expired/ });
    expect(verifySession(session({ expires: NOW }), merchant.publicKey, NOW).ok).toBe(false);
    expect(verifySession(session({ expires: NOW + MAX_SESSION_SECS + 1 }), merchant.publicKey, NOW)).toMatchObject({
      ok: false,
      error: /15 minutes/,
    });
  });

  it("rejects the right message signed by another wallet", () => {
    expect(verifySession(session({ signer: other }), merchant.publicKey, NOW)).toMatchObject({
      ok: false,
      error: /not signed by the merchant authority/,
    });
  });

  it("rejects a valid session that names another merchant", () => {
    // Signed correctly by `other` for itself, then replayed against this merchant.
    expect(verifySession(session({ names: other }), merchant.publicKey, NOW)).toMatchObject({
      ok: false,
      error: /another merchant/,
    });
  });

  it("rejects missing, malformed and garbled sessions without throwing", () => {
    const good = session();
    for (const bad of [
      null,
      {},
      { message: good.message },
      { message: good.message + "\nextra", signature: good.signature },
      { message: good.message.replace("Axios", "axios"), signature: good.signature },
      { message: good.message, signature: "0OIl" }, // not base58
      { message: good.message, signature: bs58.encode(new Uint8Array(10)) },
    ]) {
      expect(verifySession(bad, merchant.publicKey, NOW).ok).toBe(false);
    }
  });

  it("precheck needs no authority and returns the named merchant", () => {
    expect(precheckSession(session(), NOW)).toMatchObject({ ok: true, merchant: merchant.publicKey.toBase58() });
    expect(precheckSession(session({ expires: NOW - 5 }), NOW).ok).toBe(false);
  });
});
