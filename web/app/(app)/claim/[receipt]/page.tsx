"use client";

import { Suspense, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, Transaction } from "@solana/web3.js";
import { ClaimedFlash } from "@/components/buyer/viz/ClaimedFlash";
import { Panel, type Tone } from "@/components/ui/Panel";
import { StatusChip } from "@/components/ui/StatusChip";
import { buttonClass } from "@/components/ui/styles";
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
    <Suspense
      fallback={
        <Shell>
          <Notice>Loading receipt…</Notice>
        </Shell>
      }
    >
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
  // Presentation only: the confirmed claim, for the burst and the "+X.XX tUSDC" count-up.
  const [claimed, setClaimed] = useState<{ signature: string; amount: bigint } | null>(null);

  if (!key) return (
      <Shell>
        <Notice>Invalid receipt address.</Notice>
      </Shell>
    );
  if (loadError && !data) return (
      <Shell>
        <Notice>Could not load the receipt: {loadError}</Notice>
      </Shell>
    );
  if (data === undefined) return (
      <Shell>
        <Notice>Loading receipt…</Notice>
      </Shell>
    );
  if (data === null) return (
      <Shell>
        <Notice>Receipt not found (closed or wrong address).</Notice>
      </Shell>
    );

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
      const signature = await send(best.index, false);
      setClaimed({ signature, amount });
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

  // The card's one number: what the buyer can take now, what they were paid, or what is still held for them.
  const hero: { tone: Tone; label: string; value: bigint } =
    amount > ZERO
      ? { tone: "mint", label: "You're owed", value: amount }
      : r.status === "settled"
        ? { tone: "mint", label: "Paid out", value: r.paid }
        : r.status === "open"
          ? { tone: "coral", label: "Reserved for you", value: r.reserved }
          : // Expired or closed: nothing is held any more, so a quiet card with what was paid.
            { tone: "cream", label: "Paid out", value: r.paid };
  const hint = !publicKey
    ? "Connect the buyer's wallet (or its Claim Keeper delegate) to claim."
    : !authorized
      ? "The connected wallet is neither the buyer nor its Claim Keeper delegate."
      : ready && amount === ZERO
        ? `Nothing to claim: ${reason(r, points, now, grace)}.`
        : null;

  return (
    <Shell>
      <Panel as="section" tone={hero.tone} aria-label="Rebate" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <a
            href={addressUrl(key)}
            target="_blank"
            rel="noreferrer"
            className="num text-sm text-muted underline decoration-hairline-strong hover:text-fg"
          >
            Receipt {shortKey(key)}
          </a>
          <StatusChip status={r.status} />
        </div>
        <p className="mt-8 text-lg text-fg">{hero.label}</p>
        {/* w-fit: the burst centres on the number, not on the whole card. */}
        <div className="relative w-fit">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="num text-7xl leading-none tracking-[-0.06em] text-fg sm:text-8xl">
              {formatTusdc(hero.value)}
            </span>
            <span className="text-xl text-fg">tUSDC</span>
          </p>
          <ClaimedFlash claim={claimed} className="mt-4" />
        </div>
        {best && amount > ZERO && (
          <p className="mt-3">
            The price fell to <span className="num text-fg">{formatTusdc(best.price)}</span>{" "}
            {`(point #${best.index}, ${best.source === "store" ? "Store" : "Oracle"}).`} You paid{" "}
            <span className="num text-fg">{formatTusdc(r.pricePaid)}</span>.
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={claim}
            disabled={busy || !authorized || amount === ZERO}
            className={buttonClass({ variant: amount > ZERO ? "primary" : "secondary", size: "lg" })}
          >
            {amount > ZERO ? `Claim ${formatTusdc(amount)} tUSDC` : "Claim"}
          </button>
          {r.status === "settled" && (
            <button
              type="button"
              onClick={claimAgain}
              disabled={busy || !authorized}
              className={buttonClass({ variant: "secondary", size: "lg" })}
            >
              Claim again
            </button>
          )}
        </div>
        {hint && <p className="mt-3 text-sm text-muted">{hint}</p>}
        {note && (
          <p role="alert" className="mt-3 text-sm font-medium text-fg">
            Could not claim: {note}
          </p>
        )}
        {again && (
          <div role="status" className="mt-5 rounded-input border border-hairline-strong bg-surface p-4 text-sm">
            <p className="text-fg">{again.text}</p>
            {again.signature && (
              <p className="mt-1">
                Signature:{" "}
                <a href={txUrl(again.signature)} target="_blank" rel="noreferrer" className="font-mono text-fg underline">
                  {shortKey(again.signature, 8)}
                </a>
              </p>
            )}
            {again.line && <pre className="mt-2 font-mono text-xs whitespace-pre-wrap">{again.line}</pre>}
          </div>
        )}
      </Panel>

      <Panel title="Receipt" className="mt-6">
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] text-sm [&>*:nth-last-child(-n+2)]:border-b-0">
          <Detail label="Receipt">
            <a href={addressUrl(key)} target="_blank" rel="noreferrer" className="font-mono underline">
              {shortKey(key)}
            </a>
          </Detail>
          <Detail label="Buyer">
            <span className="font-mono">
              {shortKey(data.buyer)}
              {r.claimDelegate && <span className="text-muted"> · delegate {shortKey(r.claimDelegate)}</span>}
            </span>
          </Detail>
          <Detail label="Paid">
            <Amount value={r.pricePaid} />
          </Detail>
          <Detail label="Max rebate">
            <Amount value={r.maxRebate} />
          </Detail>
          <Detail label="Paid out">
            <Amount value={r.paid} />
          </Detail>
          <Detail label="Reserved">
            <Amount value={r.reserved} />
          </Detail>
          <Detail label="Status">
            <span className="capitalize">{r.status}</span>
          </Detail>
          <Detail label="Deadline">
            {ready && (
              <>
                {new Date(Number(r.deadlineTs) * 1000).toLocaleString()}
                <span className="block text-muted">
                  {deadlineLeft > 0 ? `Window ends in ${formatCountdown(deadlineLeft)}` : "Window ended"}
                  {claimLeft > 0 ? ` · claim period ends in ${formatCountdown(claimLeft)}` : " · claim period ended"}
                </span>
              </>
            )}
          </Detail>
          <Detail label="Best point">
            <span className="num">
              {best ? `#${best.index} · ${formatTusdc(best.price)} · ${best.source === "store" ? "Store" : "Oracle"}` : "none"}
            </span>
          </Detail>
          <Detail label="Claimable">
            <Amount value={amount} strong />
          </Detail>
        </dl>
      </Panel>

      <section aria-labelledby="share-blink" className="mt-10 text-sm">
        <h2 id="share-blink" className="text-2xl">
          Share as a Blink
        </h2>
        <p className="mt-3 rounded-input border border-hairline bg-surface-card px-4 py-3 font-mono break-all text-fg">
          {origin}/claim/{receiptKey}
        </p>
        <p className="mt-3 text-muted">
          Paste it into the{" "}
          <a href={INSPECTOR} target="_blank" rel="noreferrer" className="text-fg underline">
            Blinks Inspector
          </a>{" "}
          to preview the action.
        </p>
      </section>
    </Shell>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="border-b border-hairline py-3 pr-8 text-muted">{label}</dt>
      <dd className="border-b border-hairline py-3 text-fg">{children}</dd>
    </>
  );
}

function Amount({ value, strong }: { value: bigint; strong?: boolean }) {
  return (
    <span className={strong ? "num font-medium" : "num"}>
      {formatTusdc(value)} <span className="text-muted">tUSDC</span>
    </span>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-10 pb-24 sm:pt-14">
      <h1 className="text-5xl tracking-[-0.04em] sm:text-6xl">Claim your Axios rebate</h1>
      {children}
    </main>
  );
}

/** Loading, not found and error states: one quiet card under the heading. */
function Notice({ children }: { children: ReactNode }) {
  return (
    <Panel as="div" ticks className="mt-8">
      <p role="status" className="text-body">
        {children}
      </p>
    </Panel>
  );
}
