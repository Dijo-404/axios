"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { StatusChip } from "@/components/ui/StatusChip";
import { cx } from "@/components/ui/styles";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { fetchPricePoints, toPointLike, toReceiptLike, type Merchant, type Product, type Receipt } from "@/lib/accounts";
import { addressUrl } from "@/lib/explorer";
import { formatCountdown, formatTusdc, shortKey } from "@/lib/format";
import { bestPoint, claimable, type PointLike } from "@/lib/rebate";
import { buildCloseReceipt } from "@/lib/tx";
import { ClaimAgainButton } from "./ClaimAgainButton";
import { ClaimButton } from "./ClaimButton";
import { BUTTON_SECONDARY, skuText, STATUS_LABEL } from "./common";
import { DelegateToggle } from "./DelegateToggle";
import { TxButton } from "./TxButton";
import { useNow } from "./useNow";
import { ClaimedFlash, MintPulse } from "./viz/ClaimedFlash";
import { ClaimRing } from "./viz/ClaimRing";
import { GapBars } from "./viz/GapBars";
import { lowestInWindow, ringPhase } from "./viz/logic";

const ZERO = BigInt(0);
const countdown = (until: bigint, now: bigint | null) => (now === null ? "…" : formatCountdown(Number(until - now)));

/** One receipt, live: its account, its product (point_count drives a points refetch) and its merchant (grace). */
export function ReceiptRow({ pubkey, initial }: { pubkey: PublicKey; initial: Receipt }) {
  const program = useProgram();
  const { publicKey: wallet } = useWallet();
  const now = useNow();
  const live = useLiveAccount(pubkey, (d) => program.coder.accounts.decode<Receipt>("receipt", d));
  const product = useLiveAccount(initial.product, (d) => program.coder.accounts.decode<Product>("product", d));
  const merchant = useLiveAccount(initial.merchant, (d) => program.coder.accounts.decode<Merchant>("merchant", d));

  // A new PricePoint bumps product.point_count, so a merchant's price cut shows here without a reload.
  const pointCount = product.data?.pointCount.toString();
  const [points, setPoints] = useState<{ list: PointLike[] | null; error: string | null }>({ list: null, error: null });
  useEffect(() => {
    if (pointCount === undefined) return;
    let current = true;
    fetchPricePoints(program, initial.product).then(
      (ps) => current && setPoints({ list: ps.map((p) => toPointLike(p.account)), error: null }),
      (e) => current && setPoints((s) => ({ ...s, error: e instanceof Error ? e.message : String(e) })),
    );
    return () => {
      current = false;
    };
  }, [program, initial.product, pointCount]);
  // Presentation only: the last confirmed claim from this row, for the success moment.
  const [claimed, setClaimed] = useState<{ signature: string; amount: bigint } | null>(null);

  // Use the list's copy until the subscription answers; null afterwards means closed.
  const account = live.loading ? initial : live.data;
  if (!account) return null;

  const r = toReceiptLike(account);
  const grace = merchant.data ? BigInt(merchant.data.claimGraceSecs.toString()) : null;
  const ready = points.list && now !== null && grace !== null ? { list: points.list, now, grace } : null;
  const best = ready ? bestPoint(r, ready.list, ready.now, ready.grace) : null;
  const amount = best ? claimable(r, best) : ZERO;
  const owed = r.status === "open" && amount > ZERO;

  const phase = now !== null && grace !== null ? ringPhase(r, now, grace) : null;
  // Display only: the cheapest drop in the window whatever the status. bestPoint is for claiming and is null once
  // the receipt is Settled (NotOpen) or fully paid, which showed "none" next to a settled payout.
  const lowestPoint = points.list ? lowestInWindow(r, points.list) : null;
  // undefined while the points load: GapBars shows a skeleton.
  const lowest = points.list ? (lowestPoint?.price ?? null) : undefined;

  return (
    <li className="card overflow-hidden rounded-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-hairline px-5 py-4 sm:px-6">
        <h2 className="text-xl tracking-[-0.02em]">{product.data ? skuText(product.data.sku) : "…"}</h2>
        <StatusChip status={r.status}>{STATUS_LABEL[r.status]}</StatusChip>
        <a
          href={addressUrl(pubkey)}
          target="_blank"
          rel="noreferrer"
          className="num text-xs text-muted underline decoration-hairline-strong hover:text-fg"
        >
          {shortKey(pubkey)}
        </a>
        <Link href={`/claim/${pubkey.toBase58()}`} className="ml-auto text-sm text-link underline">
          Claim page (Blink)
        </Link>
      </div>

      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            <Field label="Paid">{formatTusdc(r.pricePaid)}</Field>
            <Field label="Max rebate">{formatTusdc(r.maxRebate)}</Field>
            <Field label="Paid out">{formatTusdc(r.paid)}</Field>
            <Field label="Reserved">{formatTusdc(r.reserved)}</Field>
          </dl>
          <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-6 border-t border-hairline pt-5 md:grid-cols-[auto_minmax(0,1fr)_auto]">
            <ClaimRing phase={phase} />
            <dl className="grid gap-4">
              <div>
                <dt className="text-sm text-muted">Window ends in</dt>
                <dd className="num mt-1 text-lg text-fg">{countdown(r.deadlineTs, now)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Claim period ends in</dt>
                <dd className="num mt-1 text-lg text-fg">
                  {grace === null ? "…" : countdown(r.deadlineTs + grace, now)}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Best price point</dt>
                <dd className="num mt-1.5 text-sm text-fg">
                  {!ready
                    ? points.error
                      ? `error: ${points.error}`
                      : "…"
                    : lowestPoint
                      ? `#${lowestPoint.index} · ${formatTusdc(lowestPoint.price)} · ${lowestPoint.source === "store" ? "Store" : "Oracle"}`
                      : "none"}
                </dd>
              </div>
            </dl>
            {!(points.error && !points.list) && (
              <div className="col-span-2 md:col-span-1">
                <GapBars paid={r.pricePaid} lowest={lowest} maxRebate={r.maxRebate} />
              </div>
            )}
          </div>
          {r.status === "open" && (
            <div className="mt-5 border-t border-hairline pt-5">
              <DelegateToggle receipt={pubkey} delegate={r.claimDelegate} />
            </div>
          )}
        </div>

        <div
          className={cx(
            "relative flex flex-col rounded-media p-5",
            owed ? "tone-mint" : "border border-hairline bg-surface-soft",
          )}
        >
          {owed && <MintPulse className="rounded-[26px]" />}
          <p className="text-sm text-muted">Claimable</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="num text-5xl leading-none tracking-[-0.05em] text-fg">{formatTusdc(amount)}</span>
            <span className="font-mono text-sm text-muted">tUSDC</span>
          </p>
          <ClaimedFlash claim={claimed} className="mt-4" />
          <div className="mt-auto flex flex-col gap-3 pt-6">
            {r.status === "open" && ready && (
              <ClaimButton
                receipt={pubkey}
                data={r}
                best={best}
                points={ready.list}
                now={ready.now}
                grace={ready.grace}
                onClaimed={(signature, claimedAmount) => setClaimed({ signature, amount: claimedAmount })}
              />
            )}
            {r.status === "settled" && <ClaimAgainButton receipt={pubkey} />}
            {r.status !== "open" && (
              <TxButton
                className={cx(BUTTON_SECONDARY, "w-full")}
                disabled={!wallet}
                build={() => {
                  if (!wallet) throw new Error("Connect a wallet first");
                  return buildCloseReceipt({ program, closer: wallet, receipt: pubkey });
                }}
              >
                Close and get 0.00230 SOL rent back
              </TxButton>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-1.5">
        <span className="num text-2xl tracking-[-0.03em] text-fg">{children}</span>
        <span className="font-mono text-xs text-muted">tUSDC</span>
      </dd>
    </div>
  );
}
