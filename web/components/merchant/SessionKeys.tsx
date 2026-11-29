"use client";

import { useState } from "react";
import type { Program } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import type { Axios } from "@/lib/idl/axios";
import { formatTusdc } from "@/lib/format";
import { buildGrantSession, buildRevokeSession } from "@/lib/tx";
import { useFetched, useNow, useRun } from "./hooks";
import { cutBps, positiveAmount } from "./logic";
import { BTN, BTN_SM, Card, ErrorLine, Field, INPUT, KeyLink } from "./ui";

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

  // Messages only once a field has text, so an untouched form is not red.
  const errKey = key.trim() && !sessionKey ? "Not a valid Solana public key." : null;
  const errCut = cut.trim() && bps === null ? "Enter 0 to 100." : null;
  const errMin = min.trim() && minPrice === null ? "Enter a price above 0." : null;
  const errHours = hours.trim() && !validHours ? "Enter more than 0 hours." : null;
  const errCooldown = cooldown.trim() && !validCooldown ? "Whole seconds, 0 or more." : null;
  const errUses = maxUses.trim() && !validUses ? "Whole number, 0 or more." : null;

  return (
    <Card title="Session keys" aside={<span className="text-sm text-muted">{live.length} active</span>}>
      <p className="text-sm text-body">Let a phone or bot cut prices within limits you set, so your main key stays offline.</p>
      <p className="mt-1 text-sm text-muted">
        A session key can only lower the price: by at most the max cut per change, never below the floor, once per
        cooldown, up to the max uses, until it expires or you revoke it.
      </p>
      <ul className="mt-4 flex flex-col divide-y divide-hairline border-y border-hairline">
        {live.length === 0 && (
          <li className="py-3 text-sm text-muted">
            {sessions.data ? "No active sessions. Grant one below to let a phone or bot cut prices." : "Loading…"}
          </li>
        )}
        {live.map(({ account: s }) => (
          <li key={s.sessionKey.toBase58()} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <span className="flex flex-col gap-0.5">
              <KeyLink pubkey={s.sessionKey} />
              <span className="text-muted">
                max cut {s.maxCutBps / 100}% · floor {formatTusdc(BigInt(s.minPrice.toString()))} tUSDC · expires{" "}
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
        className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!canGrant) return;
          const expiresAt = Math.floor(Date.now() / 1000) + Math.round(hrs * 3600);
          void run(() =>
            buildGrantSession({ program, authority: signer!, merchant, sessionKey: sessionKey!, maxCutBps: bps!, minPrice: minPrice!, expiresAt, cooldownSecs, maxUses: uses }),
          );
        }}
      >
        <Field label="Session public key" hint="The phone or bot's address. It can't move your funds." error={errKey} className="sm:col-span-2">
          <input className={`${INPUT} font-mono text-[13px]`} placeholder="e.g. 7FhA…at9R" value={key} onChange={(e) => setKey(e.target.value)} />
        </Field>
        <Field label="Max cut per change (%)" hint="Biggest single price drop allowed." error={errCut}>
          <input className={INPUT} inputMode="decimal" placeholder="10" value={cut} onChange={(e) => setCut(e.target.value)} />
        </Field>
        <Field label="Price floor (tUSDC)" hint="The key can never set a price below this." error={errMin}>
          <input className={INPUT} inputMode="decimal" placeholder="e.g. 12.00" value={min} onChange={(e) => setMin(e.target.value)} />
        </Field>
        <Field label="Expires in (hours)" hint="After this the key stops working." error={errHours}>
          <input className={INPUT} inputMode="decimal" placeholder="24" value={hours} onChange={(e) => setHours(e.target.value)} />
        </Field>
        <Field label="Cooldown (seconds)" hint="Minimum wait between two cuts." error={errCooldown}>
          <input className={INPUT} inputMode="numeric" placeholder="60" value={cooldown} onChange={(e) => setCooldown(e.target.value)} />
        </Field>
        <Field label="Max uses" hint="0 = unlimited until expiry." error={errUses}>
          <input className={INPUT} inputMode="numeric" placeholder="0" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
        </Field>
        <div className="flex flex-col justify-end gap-1">
          <button type="submit" className={BTN} disabled={!canGrant}>
            Grant session
          </button>
          <span className="text-xs text-muted">
            {signer ? "You'll sign one transaction." : "Connect the merchant wallet to change this."}
          </span>
        </div>
      </form>
    </Card>
  );
}
