"use client";

import { useId, useMemo, type ReactNode } from "react";
import { Sparkline } from "@/components/charts/Sparkline";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatTusdc } from "@/lib/format";
import type { PointLike } from "@/lib/rebate";
import { toTusdc } from "@/lib/viz/merchant";
import { clock } from "./logic";

type Row = { i: number; t: number; price: number; now?: true };

const ZERO = BigInt(0);
const day = (secs: number) => new Date(secs * 1000).toDateString();
const shortDate = (secs: number) => new Date(secs * 1000).toLocaleDateString([], { day: "numeric", month: "short" });

/**
 * Step sparkline of the product's price from its listing point to now: the shared Sparkline (ink, the latest point in
 * coral) with the first and last times under it. The x axis is the order of the price points, not time: a drop
 * minutes ago would otherwise be a sliver at the end of a day-long line. Times are in the end labels and the screen-reader summary.
 * `now` should be coarse (whole minutes) so the chart is not rebuilt every second.
 */
export function PriceSpark({
  points,
  error,
  price,
  now,
  className,
}: {
  points: PointLike[] | null;
  error: string | null;
  /** The product's current price (base units). */
  price: bigint;
  /** Unix seconds, or null before hydration. */
  now: number | null;
  className?: string;
}) {
  const titleId = useId();
  // Stable rows: recharts restarts its draw-in whenever `data` is a new array.
  const data = useMemo(() => {
    if (!points?.length) return null;
    const rows: Row[] = points.map((p, i) => ({ i, t: Number(p.ts), price: toTusdc(p.price) }));
    // Extend the last step to now, at the price on screen.
    if (now !== null && now > rows[rows.length - 1].t) rows.push({ i: rows.length, t: now, price: toTusdc(price), now: true });
    return rows;
  }, [points, now, price]);

  const frame = (body: ReactNode, caption: ReactNode, summary?: string) => (
    <figure aria-labelledby={titleId} className={className}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p id={titleId} className="text-sm text-fg">
          Price since listing
        </p>
        <p className="text-sm text-muted">{caption}</p>
      </div>
      {body}
      {summary && <p className="sr-only">{summary}</p>}
    </figure>
  );

  if (error) return frame(<div className="mt-2 h-16 border-b border-hairline" />, `Price history unavailable: ${error}`);
  if (!points)
    return frame(
      <>
        <Skeleton className="mt-2 h-16 w-full" />
        <span role="status" className="sr-only">
          Loading price history
        </span>
      </>,
      <Skeleton className="h-4 w-32" />,
    );
  if (!data) return frame(<div className="mt-2 h-16 border-b border-hairline" />, "No price points recorded yet");

  const listed = points[0];
  const last = data.length - 1;
  const spark = data.map((d) => ({ x: d.i, y: d.price }));
  const label = (i: number) => {
    const row = data[i];
    if (!row) return "";
    if (row.now) return "Now";
    return now !== null && day(row.t) === day(now) ? clock(row.t).slice(0, 5) : shortDate(row.t);
  };

  const delta = price - listed.price;
  const abs = delta < ZERO ? -delta : delta;
  const pct = listed.price > ZERO ? Math.round((Number(abs) / Number(listed.price)) * 1000) / 10 : 0;
  const caption =
    delta === ZERO ? (
      `No change since ${label(0)}`
    ) : (
      <>
        {delta < ZERO ? "Down" : "Up"} <span className="num text-fg">{formatTusdc(abs)}</span> tUSDC ({pct} %)
      </>
    );
  const changes = points.slice(1).map((p) => `${formatTusdc(p.price)} at ${clock(Number(p.ts)).slice(0, 5)}`);
  const summary =
    `Listed at ${formatTusdc(listed.price)} tUSDC (${label(0)}). ` +
    (changes.length ? `Price changes since: ${changes.join(", ")}. ` : "No price change since. ") +
    `Now ${formatTusdc(price)} tUSDC.`;

  return frame(
    <div aria-hidden className="mt-2">
      <Sparkline data={spark} step className="h-16 w-full" />
      <div className="flex justify-between border-t border-hairline-strong pt-1 font-mono text-[11px] text-muted">
        <span>{label(0)}</span>
        {last > 0 && <span>{label(last)}</span>}
      </div>
    </div>,
    caption,
    summary,
  );
}
