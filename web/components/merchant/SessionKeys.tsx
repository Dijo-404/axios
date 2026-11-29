"use client";

import { useState } from "react";
import type { Program } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import type { Axios } from "@/lib/idl/axios";
import { formatTusdc } from "@/lib/format";
import { buildGrantSession, buildRevokeSession } from "@/lib/tx";
import { useFetched, useNow, useRun } from "./hooks";
import { cutBps, positiveAmount } from "./logic";
import { BTN, BTN_SM, Card, ErrorLine, INPUT, KeyLink } from "./ui";

function parseKey(s: string): PublicKey | null {
  try {
    return s.trim() ? new PublicKey(s.trim()) : null;
  } catch {
    return null;
  }
}

/**
 * Session keys: the merchant authority (a wallet or a Squads vault) lets a hot key (phone, bot,
 * voice console) cut prices within a band until an expiry. Read-only without the authority wallet.
 */
export function SessionKeys({
  program,
  merchant,
  signer,
}: {
  program: Program<Axios>;
  merchant: PublicKey;
  signer: PublicKey | null;
}) {
  const { busy, run } = useRun();
  const now = useNow(60);
  const sessions = useFetched(
    // .all() adds the PriceSession discriminator; merchant sits at offset 8.
    () => program.account.priceSession.all([{ memcmp: { offset: 8, bytes: merchant.toBase58() } }]),
    merchant.toBase58(),
  );
  const [key, setKey] = useState("");
  const [cut, setCut] = useState("10");
  const [min, setMin] = useState("");
  const [hours, setHours] = useState("24");
  const [cooldown, setCooldown] = useState("60");
  const [maxUses, setMaxUses] = useState("0");

  const sessionKey = parseKey(key);
  const bps = cutBps(cut);
  const minPrice = positiveAmount(min);
  const hrs = Number(hours);
  const validHours = Number.isFinite(hrs) && hrs > 0;
  const cooldownSecs = Number(cooldown);
  const uses = Number(maxUses);
  const validCooldown = Number.isSafeInteger(cooldownSecs) && cooldownSecs >= 0;
  const validUses = Number.isInteger(uses) && uses >= 0 && uses <= 0xffffffff;
  const canGrant =
    !!signer && !busy && !!sessionKey && bps !== null && minPrice !== null && validHours && validCooldown && validUses;

  const live = (sessions.data ?? []).filter((s) => s.account.active && (now === 0 || Number(s.account.expiresAt) > now));

  return (
    <Card title="Session keys" aside={<span className="text-sm text-muted">{live.length} active</span>}>
      <p className="text-sm text-muted">
        A hot key can only cut the price, by at most the band per change, never below the floor, at most once per cooldown and up to the max uses, until it expires. The
        authority key stays cold.
      </p>
      <ul className="mt-4 flex flex-col divide-y divide-hairline border-y border-hairline">
        {live.length === 0 && <li className="py-3 text-sm text-muted">{sessions.data ? "No active sessions." : "Loading…"}</li>}
        {live.map(({ account: s }) => (
          <li key={s.sessionKey.toBase58()} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <span className="flex flex-col gap-0.5">
              <KeyLink pubkey={s.sessionKey} />
              <span className="text-muted">
                max cut {s.maxCutBps / 100}% · floor {formatTusdc(BigInt(s.minPrice.toString()))} · expires{" "}
                {new Date(Number(s.expiresAt) * 1000).toLocaleString()} · cooldown {s.cooldownSecs.toString()}s ·{" "}
                {s.uses}/{s.maxUses === 0 ? "∞" : s.maxUses} uses
              </span>
            </span>
            <button
              type="button"
              className={BTN_SM}
              disabled={!signer || busy}
              onClick={() => void run(() => buildRevokeSession({ program, authority: signer!, merchant, sessionKey: s.sessionKey }))}
            >
              Revoke
            </button>
          </li>
        ))}
      </ul>
      <ErrorLine error={sessions.error} />
      <form
        className="mt-5 grid grid-cols-2 gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!canGrant) return;
          const expiresAt = Math.floor(Date.now() / 1000) + Math.round(hrs * 3600);
          void run(() =>
            buildGrantSession({ program, authority: signer!, merchant, sessionKey: sessionKey!, maxCutBps: bps!, minPrice: minPrice!, expiresAt, cooldownSecs, maxUses: uses }),
          );
        }}
      >
        <input
          className={`${INPUT} col-span-2 font-mono text-[13px]`}
          placeholder="Session public key"
          aria-label="Session public key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <input className={INPUT} inputMode="decimal" aria-label="Max cut per change (%)" placeholder="Max cut %" value={cut} onChange={(e) => setCut(e.target.value)} />
        <input className={INPUT} inputMode="decimal" aria-label="Min price (tUSDC)" placeholder="Min price" value={min} onChange={(e) => setMin(e.target.value)} />
        <input className={INPUT} inputMode="decimal" aria-label="Expiry (hours)" placeholder="Hours" value={hours} onChange={(e) => setHours(e.target.value)} />
        <input className={INPUT} inputMode="numeric" aria-label="Cooldown between changes (seconds)" placeholder="Cooldown s" value={cooldown} onChange={(e) => setCooldown(e.target.value)} />
        <input className={INPUT} inputMode="numeric" aria-label="Max uses (0 = unlimited)" placeholder="Max uses (0 = ∞)" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
        <button type="submit" className={BTN} disabled={!canGrant}>
          Grant
        </button>
      </form>
      {!signer && <p className="mt-3 text-sm text-muted">Connect the merchant authority to grant or revoke.</p>}
    </Card>
  );
}
