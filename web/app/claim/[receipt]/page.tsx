"use client";

import { Suspense, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, Transaction } from "@solana/web3.js";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { SendTxError, useSendTx } from "@/hooks/useSendTx";
import { addressUrl, txUrl } from "@/lib/explorer";
import { formatCountdown, formatTusdc, shortKey } from "@/lib/format";
import { bestPoint, claimable, eligibility, type PointLike, type ReceiptLike } from "@/lib/rebate";
import { claimTx, readClaim, type ClaimData } from "./actions";

const ZERO = BigInt(0);
const INSPECTOR = "https://www.blinks.xyz/inspector";

// Server snapshots keep Date.now() and window out of the prerender; the client value replaces them after hydration.
const everySecond = (cb: () => void) => {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
};
const never = () => () => {};
const nowSecs = () => Math.floor(Date.now() / 1000);
const raw = (d: Buffer) => d;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Same texts as the Blink GET: eligibility() of the cheapest point at or after first_point (D4). */
function reason(r: ReceiptLike, points: PointLike[], now: bigint, grace: bigint): string {
  const cheapest = points
    .filter((p) => p.index >= r.firstPoint)
    .reduce<PointLike | null>((a, p) => (!a || p.price < a.price || (p.price === a.price && p.index < a.index) ? p : a), null);
  if (!cheapest) return "no price drop since purchase";
  const e = eligibility(r, cheapest, now, grace);
  if (e.ok) return "nothing to claim";
  switch (e.error) {
    case "NotOpen":
      return r.status === "settled" ? "already settled" : "expired";
    case "PointBeforePurchase":
      return "no price drop since purchase";
    case "DropOutsideWindow":
      return "price dropped after the protection window";
    case "ClaimWindowClosed":
      return "claim period closed";
    case "NoPriceDrop":
      return "no price drop yet";
    case "NothingToClaim":
      return "already claimed in full";
  }
}

// useParams() is runtime data under cacheComponents: Suspense lets the shell prerender.
export default function ClaimPage() {
  return (
    <Suspense fallback={<Shell>Loading receipt…</Shell>}>
      <Claim />
    </Suspense>
  );
}

function Claim() {
  const { receipt: param } = useParams<{ receipt: string }>();
  const key = useMemo(() => {
    try {
      return new PublicKey(param);
    } catch {
      return null;
    }
  }, [param]);

  const { publicKey } = useWallet();
  const sendTx = useSendTx();
  const now = BigInt(useSyncExternalStore(everySecond, nowSecs, () => 0));
  const origin = useSyncExternalStore(never, () => window.location.origin, () => "");

  // undefined = loading, null = receipt not found.
  const [data, setData] = useState<ClaimData | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const product = data?.product;
  const productKey = useMemo(() => (product ? new PublicKey(product) : null), [product]);
  // Reload on any change to the receipt (claim, expire, close) or product (new price point), and after own txs.
  const receiptBytes = useLiveAccount(key, raw).data;
  const productBytes = useLiveAccount(productKey, raw).data;
  useEffect(() => {
    if (!key) return;
    let live = true;
    readClaim(key.toBase58()).then(
      (d) => {
        if (!live) return;
        setData(d);
        setLoadError(null);
      },
      (e) => {
        if (live) setLoadError(message(e));
      },
    );
    return () => {
      live = false;
    };
  }, [key, receiptBytes, productBytes]);

  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [again, setAgain] = useState<{ text: string; signature?: string; line?: string } | null>(null);

  if (!key) return <Shell>Invalid receipt address.</Shell>;
  if (loadError && !data) return <Shell>Could not load the receipt: {loadError}</Shell>;
  if (data === undefined) return <Shell>Loading receipt…</Shell>;
  if (data === null) return <Shell>Receipt not found (closed or wrong address).</Shell>;

  const { receipt: r, points, grace } = data;
  const ready = now > ZERO;
  const best = ready ? bestPoint(r, points, now, grace) : null;
  const amount = best ? claimable(r, best) : ZERO;
  const wallet = publicKey?.toBase58();
  const authorized = !!wallet && (wallet === data.buyer || wallet === r.claimDelegate);
  const receiptKey = key.toBase58();

  /** Server builds the unsigned claim with lib/tx buildClaim (same builder as the Blink POST); the wallet signs. */
  async function send(pointIndex: bigint, skipPreflight: boolean): Promise<string> {
    if (!wallet) throw new Error("Connect a wallet first");
    const b64 = await claimTx(receiptKey, wallet, pointIndex);
    const tx = Transaction.from(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    return sendTx(tx, { skipPreflight });
  }

  async function claim() {
    if (!best) return;
    setBusy(true);
    setNote(null);
    try {
      await send(best.index, false);
    } catch (e) {
      if (!(e instanceof SendTxError)) setNote(message(e)); // SendTxError is already toasted
    } finally {
      setBusy(false);
    }
  }

  // D13: claim against point #1 on a Settled receipt with skipPreflight, so the program itself refuses it.
  async function claimAgain() {
    setBusy(true);
    setAgain(null);
    try {
      const signature = await send(BigInt(1), true);
      setAgain({ text: "The second claim landed (unexpected).", signature });
    } catch (e) {
      const err = e instanceof SendTxError ? e : null;
      setAgain({ text: message(e), signature: err?.signature, line: err?.logs?.find((l) => l.includes("NotOpen")) });
    } finally {
      setBusy(false);
    }
  }

  const deadlineLeft = Number(r.deadlineTs - now);
  const claimLeft = Number(r.deadlineTs + grace - now);

  return (
    <Shell>
      <dl className="mt-6 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted">Receipt</dt>
        <dd>
          <a href={addressUrl(key)} target="_blank" rel="noreferrer" className="font-mono underline">
            {shortKey(key)}
          </a>
        </dd>
        <dt className="text-muted">Buyer</dt>
        <dd className="font-mono">
          {shortKey(data.buyer)}
          {r.claimDelegate && <span className="text-muted"> · delegate {shortKey(r.claimDelegate)}</span>}
        </dd>
        <dt className="text-muted">Paid</dt>
        <dd>{formatTusdc(r.pricePaid)} tUSDC</dd>
        <dt className="text-muted">Max rebate</dt>
        <dd>{formatTusdc(r.maxRebate)} tUSDC</dd>
        <dt className="text-muted">Paid out</dt>
        <dd>{formatTusdc(r.paid)} tUSDC</dd>
        <dt className="text-muted">Reserved</dt>
        <dd>{formatTusdc(r.reserved)} tUSDC</dd>
        <dt className="text-muted">Status</dt>
        <dd className="capitalize">{r.status}</dd>
        <dt className="text-muted">Deadline</dt>
        <dd>
          {ready && (
            <>
              {new Date(Number(r.deadlineTs) * 1000).toLocaleString()}
              <span className="text-muted">
                {deadlineLeft > 0 ? ` · window ends in ${formatCountdown(deadlineLeft)}` : " · window ended"}
                {claimLeft > 0 ? ` · claim period ends in ${formatCountdown(claimLeft)}` : " · claim period ended"}
              </span>
            </>
          )}
        </dd>
        <dt className="text-muted">Best point</dt>
        <dd>{best ? `#${best.index} · ${formatTusdc(best.price)} · ${best.source === "store" ? "Store" : "Oracle"}` : "none"}</dd>
        <dt className="text-muted">Claimable</dt>
        <dd className="font-semibold">{formatTusdc(amount)} tUSDC</dd>
      </dl>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={claim}
          disabled={busy || !authorized || amount === ZERO}
          className="rounded bg-teal-700 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {amount > ZERO ? `Claim ${formatTusdc(amount)} tUSDC` : "Claim"}
        </button>
        {r.status === "settled" && (
          <button
            type="button"
            onClick={claimAgain}
            disabled={busy || !authorized}
            className="rounded border border-border px-4 py-2 font-medium disabled:opacity-50"
          >
            Claim again
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-muted">
        {!publicKey
          ? "Connect the buyer's wallet (or its Claim Keeper delegate) to claim."
          : !authorized
            ? "The connected wallet is neither the buyer nor its Claim Keeper delegate."
            : ready && amount === ZERO
              ? `Nothing to claim: ${reason(r, points, now, grace)}.`
              : null}
      </p>
      {note && <p className="mt-2 text-sm text-red-600">{note}</p>}
      {again && (
        <div className="mt-4 rounded border border-border bg-surface p-3 text-sm">
          <p>{again.text}</p>
          {again.signature && (
            <p className="mt-1">
              Signature:{" "}
              <a href={txUrl(again.signature)} target="_blank" rel="noreferrer" className="font-mono underline">
                {shortKey(again.signature, 8)}
              </a>
            </p>
          )}
          {again.line && <pre className="mt-1 whitespace-pre-wrap font-mono text-xs">{again.line}</pre>}
        </div>
      )}

      <section className="mt-8 text-sm">
        <h2 className="font-medium">Share as a Blink</h2>
        <p className="mt-1 break-all font-mono">
          {origin}/claim/{receiptKey}
        </p>
        <p className="mt-1 text-muted">
          Paste it into the{" "}
          <a href={INSPECTOR} target="_blank" rel="noreferrer" className="underline">
            Blinks Inspector
          </a>{" "}
          to preview the action.
        </p>
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
      <h1 className="text-2xl font-semibold">Claim your Axios rebate</h1>
      {children}
    </main>
  );
}
