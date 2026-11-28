"use client";

import { useMemo, useState } from "react";
import type { ProgramAccount } from "@anchor-lang/core";
import { Bars, type BarDatum } from "@/components/charts/Bars";
import { ChartCard, ChartEmpty, LiveBadge, Swatch } from "@/components/charts/ChartCard";
import { Donut } from "@/components/charts/Donut";
import { ProgressRing } from "@/components/charts/ProgressRing";
import { StepLine, type LineRow } from "@/components/charts/StepLine";
import { GRID, SERIES } from "@/components/charts/theme";
import { toPointLike, toReceiptLike, type PricePoint, type Receipt } from "@/lib/accounts";
import type { HistoryEvent } from "@/lib/events";
import { formatTusdc } from "@/lib/format";
import {
  discountPct,
  priceSeries,
  rebatesPaid,
  releaseBuckets,
  revenue,
  statusCounts,
  toTusdc,
  vaultSplit,
} from "@/lib/viz/merchant";
import { useNow } from "./hooks";

type Amount = bigint | null;
const SOURCE = { store: "Store", oracle: "Agent oracle", now: "Now" } as const;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The merchant dashboard charts, laid out as one grid under the stat cards. Everything is derived from data the
 * page already loads; the clock is read in 5 s steps, so the live charts re-bucket without re-rendering every second.
 */
export function MerchantCharts({
  vault,
  reserved,
  price,
  graceSecs,
  points,
  receipts,
  history,
}: {
  vault: Amount;
  reserved: Amount;
  price: Amount;
  graceSecs: Amount;
  points: ProgramAccount<PricePoint>[] | null;
  receipts: ProgramAccount<Receipt>[] | null;
  history: HistoryEvent[] | null;
}) {
  const now = useNow(5);
  const pts = useMemo(() => points?.map((p) => toPointLike(p.account)) ?? null, [points]);
  const rcs = useMemo(
    () => receipts?.map((r) => ({ key: r.publicKey.toBase58(), r: toReceiptLike(r.account) })) ?? null,
    [receipts],
  );

  return (
    <section aria-label="Charts" className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
      <PriceChart points={pts} price={price} now={now} className="md:col-span-2 lg:col-span-4" />
      <VaultChart vault={vault} reserved={reserved} className="lg:col-span-2" />
      <ReleaseChart receipts={rcs?.map((x) => x.r) ?? null} graceSecs={graceSecs} now={now} className="lg:col-span-2" />
      <StatusChart
        receipts={rcs?.map((x) => x.r) ?? null}
        points={pts}
        graceSecs={graceSecs}
        history={history}
        now={now}
        className="lg:col-span-2"
      />
      <RebateChart receipts={rcs} history={history} className="md:col-span-2 lg:col-span-2" />
    </section>
  );
}

function PriceChart({
  points,
  price,
  now,
  className,
}: {
  points: ReturnType<typeof toPointLike>[] | null;
  price: Amount;
  now: number;
  className?: string;
}) {
  // The trailing "now" step only moves when the data changes: moving it every 5 s would replay the line animation.
  const [at, setAt] = useState({ points, price, now });
  if (now > 0 && (at.points !== points || at.price !== price || at.now === 0)) setAt({ points, price, now });
  const series = useMemo(() => (points ? priceSeries(points, at.now, price) : null), [points, at.now, price]);
  const real = series?.filter((s) => s.source !== "now") ?? [];
  const rows: LineRow[] = (series ?? []).map((s) => ({ x: s.t, price: s.price, source: s.source }));
  const low = real.length ? Math.min(...real.map((s) => s.price)) : null;
  const high = real.length ? Math.max(...real.map((s) => s.price)) : null;
  const oracle = real.filter((s) => s.source === "oracle").length;
  const caption =
    price === null || low === null || high === null
      ? "Every price change is a permanent on-chain point."
      : low < toTusdc(price)
        ? `Lowest ${low.toFixed(2)}, now ${formatTusdc(price)} tUSDC. A drop below what a buyer paid is claimable in their window.`
        : high > toTusdc(price)
          ? `Cut from ${high.toFixed(2)} to ${formatTusdc(price)} tUSDC. Buyers who paid more can claim the difference in their window.`
          : `Steady at ${formatTusdc(price)} tUSDC. A cut below what a buyer paid becomes claimable at once.`;
  // Zoom to the changes: a cut made minutes ago would otherwise be a sliver at the end of an axis that starts at listing.
  const end = rows.length ? rows[rows.length - 1].x : 0;
  const firstChange = real[1]?.t;
  const from = firstChange === undefined ? undefined : Math.max(real[0].t, firstChange - Math.max(60, end - firstChange));
  return (
    <ChartCard
      className={className}
      title="Price history"
      caption={caption}
      aside={series && <span className="label-mono text-[11px] text-muted">{plural(real.length, "point")}</span>}
      summary={
        real.length
          ? `Price points, oldest first: ${real
              .map((s) => `${s.price.toFixed(2)} tUSDC by ${SOURCE[s.source]} at ${new Date(s.t * 1000).toLocaleString()}`)
              .join("; ")}.`
          : "No price points yet."
      }
      legend={[
        { label: "Store", color: SERIES.ink, shape: "dot" },
        { label: `Agent oracle${oracle ? ` (${oracle})` : ""}`, color: SERIES.coral, shape: "diamond" },
        { label: "Current price", color: SERIES.ink, shape: "dash" },
      ]}
      empty={
        series === null ? (
          <ChartEmpty glyph="line" title="Loading price points…" className="min-h-48 sm:min-h-64" />
        ) : real.length === 0 ? (
          <ChartEmpty glyph="line" title="No price points yet" hint="Listing the product writes the first one." className="min-h-48 sm:min-h-64" />
        ) : undefined
      }
    >
      <StepLine
        data={rows}
        series={[
          {
            key: "price",
            label: "Price",
            color: SERIES.ink,
            marker: (r) =>
              r.source === "store"
                ? { shape: "circle", color: SERIES.ink }
                : r.source === "oracle"
                  ? { shape: "diamond", color: SERIES.coral }
                  : null,
            describe: (r) => SOURCE[r.source as keyof typeof SOURCE] ?? "Price",
          },
        ]}
        reference={price === null ? undefined : { y: toTusdc(price), label: `now ${formatTusdc(price)}` }}
        from={from}
      />
    </ChartCard>
  );
}

function VaultChart({ vault, reserved, className }: { vault: Amount; reserved: Amount; className?: string }) {
  const split = vaultSplit(vault, reserved);
  const pct = (part: bigint) => (split && split.total > BigInt(0) ? ` (${((toTusdc(part) / toTusdc(split.total)) * 100).toFixed(0)}%)` : "");
  return (
    <ChartCard
      ticks
      className={className}
      title="Vault"
      caption={
        !split
          ? "Reserved backs open receipts; the rest is withdrawable."
          : split.total === BigInt(0)
            ? "The vault is empty. Fund it so buys can reserve rebates."
            : split.reserved === BigInt(0)
              ? `All ${formatTusdc(split.total)} tUSDC is withdrawable: no open receipt holds a reserve.`
              : `${formatTusdc(split.available)} tUSDC is withdrawable; ${formatTusdc(split.reserved)} stays locked for open receipts.`
      }
      summary={
        split
          ? `Vault ${formatTusdc(split.total)} tUSDC: ${formatTusdc(split.available)} available, ${formatTusdc(split.reserved)} reserved.`
          : "Vault loading."
      }
      legend={
        split
          ? [
              { label: `Available${pct(split.available)}`, color: SERIES.ink, value: formatTusdc(split.available) },
              { label: `Reserved${pct(split.reserved)}`, color: SERIES.coral, value: formatTusdc(split.reserved) },
            ]
          : undefined
      }
      empty={split ? undefined : <ChartEmpty glyph="ring" title="Loading vault…" className="min-h-40 sm:min-h-52" />}
    >
      {split && (
        <Donut
          slices={[
            { key: "available", label: "Available", value: toTusdc(split.available), display: `${formatTusdc(split.available)} tUSDC`, color: SERIES.ink },
            { key: "reserved", label: "Reserved", value: toTusdc(split.reserved), display: `${formatTusdc(split.reserved)} tUSDC`, color: SERIES.coral },
          ]}
          centre={{ value: formatTusdc(split.total), caption: "tUSDC in vault" }}
        />
      )}
    </ChartCard>
  );
}

function ReleaseChart({
  receipts,
  graceSecs,
  now,
  className,
}: {
  receipts: ReturnType<typeof toReceiptLike>[] | null;
  graceSecs: Amount;
  now: number;
  className?: string;
}) {
  const ready = receipts !== null && graceSecs !== null && now > 0;
  const buckets = ready ? releaseBuckets(receipts, graceSecs, now) : [];
  const data: BarDatum[] = buckets.map((b, i) => ({
    key: b.key,
    label: b.label,
    value: toTusdc(b.reserved),
    display: formatTusdc(b.reserved),
    color: i === 0 ? SERIES.coral : SERIES.ink,
    note: plural(b.receipts, "receipt"),
  }));
  const first = buckets.find((b) => b.receipts > 0);
  const grace = graceSecs === null ? "" : ` + ${graceSecs.toString()} s grace`;
  return (
    <ChartCard
      className={className}
      title="Reserve release"
      aside={<LiveBadge />}
      caption={
        !first
          ? `Reserved tUSDC by when Expire can free it (deadline${grace}).`
          : first.key === "b0"
            ? `${formatTusdc(first.reserved)} tUSDC can be freed now with Expire.`
            : `Next ${formatTusdc(first.reserved)} tUSDC frees in ${first.label}.`
      }
      summary={
        buckets.length
          ? `Reserved tUSDC by time until expirable: ${buckets.map((b) => `${b.label} ${formatTusdc(b.reserved)} (${plural(b.receipts, "receipt")})`).join(", ")}.`
          : "Nothing reserved."
      }
      legend={buckets.length ? [{ label: "Expirable now", color: SERIES.coral, shape: "bar" }, { label: "Still in window or grace", color: SERIES.ink, shape: "bar" }] : undefined}
      empty={
        !ready ? (
          <ChartEmpty title="Loading receipts…" />
        ) : buckets.length === 0 ? (
          <ChartEmpty title="Nothing reserved" hint="Each buy reserves its max rebate here until it is claimed or expires." />
        ) : undefined
      }
    >
      <Bars data={data} unit="tUSDC" />
    </ChartCard>
  );
}

function StatusChart({
  receipts,
  points,
  graceSecs,
  history,
  now,
  className,
}: {
  receipts: ReturnType<typeof toReceiptLike>[] | null;
  points: ReturnType<typeof toPointLike>[] | null;
  graceSecs: Amount;
  history: HistoryEvent[] | null;
  now: number;
  className?: string;
}) {
  const ready = receipts !== null && points !== null && graceSecs !== null && now > 0;
  const closed = history?.filter((e) => e.name === "ReceiptClosed").length ?? 0;
  const counts = ready ? statusCounts(receipts, points, now, graceSecs, closed) : [];
  const n = Object.fromEntries(counts.map((c) => [c.status, c.count]));
  const total = counts.reduce((a, c) => a + c.count, 0);
  const data: BarDatum[] = counts.map((c) => ({
    key: c.status,
    label: c.label,
    value: c.count,
    display: String(c.count),
    color: c.status === "claimable" ? SERIES.coral : SERIES.ink,
    note: c.status === "closed" ? "from the last 25 transactions" : c.status === "claimable" ? "open, with a drop to claim" : undefined,
  }));
  return (
    <ChartCard
      className={className}
      title="Receipts by status"
      caption={
        !ready || total === 0
          ? "Where every receipt stands, from open to closed."
          : n.claimable
            ? `${plural(n.claimable, "receipt")} can claim a rebate right now.`
            : `No receipt has a rebate to claim; ${n.open} open.`
      }
      summary={ready ? `Receipts: ${counts.map((c) => `${c.label} ${c.count}`).join(", ")}. Closed counts the last 25 transactions.` : "Receipts loading."}
      legend={total ? [{ label: "Claimable", color: SERIES.coral, shape: "bar" }, { label: "Other statuses", color: SERIES.ink, shape: "bar" }] : undefined}
      empty={
        !ready ? (
          <ChartEmpty title="Loading receipts…" />
        ) : total === 0 ? (
          <ChartEmpty title="No receipts yet" hint="A buy on the Shop tab creates the first one." />
        ) : undefined
      }
    >
      <Bars data={data} integer horizontal />
    </ChartCard>
  );
}

function RebateChart({
  receipts,
  history,
  className,
}: {
  receipts: { key: string; r: ReturnType<typeof toReceiptLike> }[] | null;
  history: HistoryEvent[] | null;
  className?: string;
}) {
  const ready = receipts !== null;
  const events = (name: string) => (history ?? []).filter((e) => e.name === name);
  const issued = events("ReceiptIssued").map((e) => ({
    receipt: e.data.receipt.toString(),
    pricePaid: BigInt(e.data.pricePaid.toString()),
  }));
  const claimed = events("RebateClaimed").map((e) => ({
    receipt: e.data.receipt.toString(),
    paid: BigInt(e.data.paid.toString()),
  }));
  // Rebates over the same receipts as revenue (not merchant.totalPaid, which is all time): see rebatesPaid.
  const rev = ready ? revenue(receipts.map((x) => ({ key: x.key, pricePaid: x.r.pricePaid })), issued) : BigInt(0);
  const paid = ready ? rebatesPaid(receipts.map((x) => ({ key: x.key, paid: x.r.paid })), issued, claimed) : BigInt(0);
  const pct = ready ? discountPct(paid, rev) : null;
  return (
    <ChartCard
      className={className}
      title="Rebates vs revenue"
      caption={pct === null ? "What the guarantee has cost, as a share of sales." : `Buyers got back ${pct.toFixed(2)}% of what they paid.`}
      summary={
        ready && pct !== null
          ? `Revenue ${formatTusdc(rev)} tUSDC, rebates paid ${formatTusdc(paid)} tUSDC, effective discount ${pct.toFixed(2)}%. Counted over receipts on-chain plus closed ones bought in the last 25 transactions.`
          : "No revenue yet."
      }
      empty={
        !ready ? (
          <ChartEmpty glyph="ring" title="Loading sales…" />
        ) : pct === null ? (
          <ChartEmpty glyph="ring" title="No sales yet" hint="Revenue and rebates appear after the first buy." />
        ) : undefined
      }
    >
      {ready && pct !== null && (
        <div className="flex flex-col items-center gap-5 sm:flex-row md:flex-col lg:flex-col xl:flex-row">
          <ProgressRing value={pct / 100} centre={`${pct.toFixed(2)}%`} caption="effective discount" size={156} thickness={12} />
          <dl className="grid w-full grid-cols-3 gap-3 sm:grid-cols-1 md:grid-cols-3 xl:grid-cols-1">
            {(
              [
                ["Revenue", rev, GRID],
                ["Rebates paid", paid, SERIES.coral],
                ["Net", rev - paid, null],
              ] as const
            ).map(([term, v, color]) => (
              <div key={term} className="min-w-0">
                <dt className="flex items-center gap-1.5 text-xs text-muted">
                  {color && <Swatch color={color} shape="bar" />}
                  {term}
                </dt>
                <dd className="num mt-1 text-lg text-fg">{formatTusdc(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </ChartCard>
  );
}
