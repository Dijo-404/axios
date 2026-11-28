"use client";

import { useId, useMemo, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatTusdc } from "@/lib/format";
import type { PointLike } from "@/lib/rebate";
import { clock, DRAW_MS, GRID, INK, TICK, TOOLTIP, tusdc } from "./chart";

type Row = { i: number; t: number; price: number; now?: true };

const ZERO = BigInt(0);
const day = (secs: number) => new Date(secs * 1000).toDateString();
const shortDate = (secs: number) => new Date(secs * 1000).toLocaleDateString([], { day: "numeric", month: "short" });

/**
 * Step sparkline of the product's price from its listing point to now (one series, ink), with a hairline at the
 * listing price. The x axis is the order of the price points, not time: a drop minutes ago would otherwise be a
 * sliver at the end of a day-long line. Times are in the end ticks, the tooltip and the screen-reader summary.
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
  const reduce = useReducedMotion();
  const titleId = useId();
  // Stable rows: recharts restarts its draw-in whenever `data` is a new array.
  const data = useMemo(() => {
    if (!points?.length) return null;
    const rows: Row[] = points.map((p, i) => ({ i, t: Number(p.ts), price: tusdc(p.price) }));
    // Extend the last step to now, at the price on screen.
    if (now !== null && now > rows[rows.length - 1].t) rows.push({ i: rows.length, t: now, price: tusdc(price), now: true });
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
  const prices = data.map((d) => d.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const pad = Math.max((hi - lo) * 0.2, hi * 0.04);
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
    <div aria-hidden className="mt-2 h-16 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 6 }} accessibilityLayer={false}>
          <XAxis
            dataKey="i"
            type="number"
            domain={[0, Math.max(last, 1)]}
            ticks={last > 0 ? [0, last] : [0]}
            interval={0}
            height={18}
            tickLine={false}
            axisLine={{ stroke: GRID }}
            // Edge ticks anchor inward, so neither label is clipped.
            tick={({ x, y, payload, index }) => (
              <text x={Number(x)} y={Number(y) + 10} textAnchor={index === 0 ? "start" : "end"} {...TICK}>
                {label(Number(payload.value))}
              </text>
            )}
          />
          <YAxis hide domain={[lo - pad, hi + pad]} />
          <ReferenceLine y={tusdc(listed.price)} stroke={GRID} />
          <Tooltip
            cursor={{ stroke: GRID }}
            contentStyle={TOOLTIP}
            itemStyle={{ color: INK, padding: 0 }}
            labelStyle={{ color: "#6A6A6A", marginBottom: 2 }}
            separator=""
            labelFormatter={(i) => {
              const row = data[Number(i)];
              if (!row) return "";
              if (row.now) return "Now";
              return now !== null && day(row.t) === day(now) ? clock(row.t) : `${shortDate(row.t)}, ${clock(row.t)}`;
            }}
            formatter={(v) => [`${Number(v).toFixed(2)} tUSDC`, ""]}
          />
          <Line
            type="stepAfter"
            dataKey="price"
            stroke={INK}
            strokeWidth={2}
            strokeLinejoin="round"
            dot={(p: { cx?: number; cy?: number; index?: number }) =>
              p.index === last ? (
                <circle key="end" cx={p.cx} cy={p.cy} r={4} fill={INK} stroke="#FFFFFF" strokeWidth={2} />
              ) : (
                <g key={p.index} />
              )
            }
            activeDot={{ r: 4, fill: INK, stroke: "#FFFFFF", strokeWidth: 2 }}
            isAnimationActive={!reduce}
            animationDuration={DRAW_MS}
            animationEasing="ease-out"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>,
    caption,
    summary,
  );
}
