"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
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

  // Use the list's copy until the subscription answers; null afterwards means closed.
  const account = live.loading ? initial : live.data;
  if (!account) return null;

  const r = toReceiptLike(account);
  const grace = merchant.data ? BigInt(merchant.data.claimGraceSecs.toString()) : null;
  const ready = points.list && now !== null && grace !== null ? { list: points.list, now, grace } : null;
  const best = ready ? bestPoint(r, ready.list, ready.now, ready.grace) : null;

  const fields: [string, string][] = [
    ["Paid", `${formatTusdc(r.pricePaid)} tUSDC`],
    ["Max rebate", `${formatTusdc(r.maxRebate)} tUSDC`],
    ["Paid out", `${formatTusdc(r.paid)} tUSDC`],
    ["Reserved", `${formatTusdc(r.reserved)} tUSDC`],
    ["Window ends in", countdown(r.deadlineTs, now)],
    ["Claim period ends in", grace === null ? "…" : countdown(r.deadlineTs + grace, now)],
    [
      "Best price point",
      !ready ? (points.error ? `error: ${points.error}` : "…") : best ? `#${best.index} · ${formatTusdc(best.price)} · ${best.source === "store" ? "Store" : "Oracle"}` : "none",
    ],
    ["Claimable", best ? `${formatTusdc(claimable(r, best))} tUSDC` : "0.00 tUSDC"],
  ];

  return (
    <li className="rounded-lg border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">{product.data ? skuText(product.data.sku) : "…"}</h2>
        <span className="rounded bg-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-800">{STATUS_LABEL[r.status]}</span>
        <a href={addressUrl(pubkey)} target="_blank" rel="noreferrer" className="font-mono text-xs text-muted underline">
          {shortKey(pubkey)}
        </a>
        <Link href={`/claim/${pubkey.toBase58()}`} className="ml-auto text-sm text-sky-600 underline">
          Claim page (Blink)
        </Link>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap items-start gap-4">
        {r.status === "open" && ready && (
          <ClaimButton receipt={pubkey} data={r} best={best} points={ready.list} now={ready.now} grace={ready.grace} />
        )}
        {r.status === "open" && <DelegateToggle receipt={pubkey} delegate={r.claimDelegate} />}
        {r.status === "settled" && <ClaimAgainButton receipt={pubkey} />}
        {r.status !== "open" && (
          <TxButton
            className={BUTTON_SECONDARY}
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
    </li>
  );
}
