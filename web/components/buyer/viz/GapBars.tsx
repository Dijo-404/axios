"use client";

import { useId, useMemo } from "react";
import { Bar, BarChart, Cell, LabelList, Tooltip, XAxis, YAxis } from "recharts";
import { TooltipCard } from "@/components/charts/ChartCard";
import { BASELINE, SERIES, SURFACE, TICK, useChartMotion } from "@/components/charts/theme";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatTusdc } from "@/lib/format";
import { owed } from "@/lib/rebate";
import { toTusdc as tusdc } from "@/lib/viz/merchant";

const { ink: INK, coral: CORAL, mint: MINT } = SERIES;

const W = 176;
const H = 128;

/**
 * Two columns on a zero baseline: what the buyer paid (ink) and the lowest price inside their window (coral), with the
 * gap stacked on top in mint, so both columns reach the price paid. `lowest` null = no drop counts yet; undefined =
 * the price points are still loading.
 */
export function GapBars({ paid, lowest, maxRebate }: { paid: bigint; lowest: bigint | null | undefined; maxRebate: bigint }) {
  const anim = useChartMotion();
  const titleId = useId();
  // Stable rows: the row re-renders every second (countdowns), and recharts restarts its draw-in (hiding the labels)
  // whenever `data` is a new array.
  const data = useMemo(
    () => [
      { name: "Paid", price: tusdc(paid), gap: null },
      { name: "Lowest", price: lowest == null ? null : tusdc(lowest), gap: lowest == null ? null : tusdc(paid - lowest) },
    ],
    [paid, lowest],
  );
  if (lowest === undefined) return <Skeleton className="h-40 w-44" />;

  const gap = lowest === null ? null : paid - lowest;
  const back = lowest === null ? BigInt(0) : owed(paid, lowest, maxRebate);
  const summary =
    lowest === null
      ? `Paid ${formatTusdc(paid)} tUSDC. No lower price inside the window yet.`
      : `Paid ${formatTusdc(paid)} tUSDC; lowest price inside the window ${formatTusdc(lowest)} tUSDC; ` +
        `gap ${formatTusdc(gap ?? BigInt(0))}, rebate ${formatTusdc(back)} tUSDC.`;

  return (
    <figure aria-labelledby={titleId} className="w-44 shrink-0">
      <p id={titleId} className="text-xs text-muted">
        Paid vs lowest in window
      </p>
      <div aria-hidden className="mt-1">
        <BarChart
          width={W}
          height={H}
          data={data}
          margin={{ top: 18, right: 4, bottom: 0, left: 4 }}
          barCategoryGap="20%"
          accessibilityLayer={false}
        >
          <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: BASELINE }} tick={TICK} height={20} interval={0} />
          <YAxis hide domain={[0, tusdc(paid)]} />
          <Tooltip
            cursor={false}
            isAnimationActive={false}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const rows = payload
                .filter((p) => typeof p.value === "number")
                .map((p) => ({
                  color: p.dataKey === "gap" ? MINT : label === "Paid" ? INK : CORAL,
                  name: p.dataKey === "gap" ? "Gap" : "Price",
                  value: `${Number(p.value).toFixed(2)} tUSDC`,
                }));
              return <TooltipCard title={String(label)} rows={rows} />;
            }}
          />
          <Bar dataKey="price" stackId="col" radius={[6, 6, 0, 0]} {...anim}>
            {data.map((d) => (
              <Cell key={d.name} fill={d.name === "Paid" ? INK : CORAL} />
            ))}
            {/* Paid above its column; the lowest price inside its coral column (the gap is stacked on top of it). */}
            <LabelList
              dataKey="price"
              content={(p) => {
                if (typeof p.value !== "number") return null;
                const x = Number(p.x) + Number(p.width) / 2;
                const y = p.index === 0 ? Number(p.y) - 6 : Number(p.y) + 15;
                return (
                  <text x={x} y={y} textAnchor="middle" {...TICK} fill={INK}>
                    {p.value.toFixed(2)}
                  </text>
                );
              }}
            />
          </Bar>
          {/* 2px surface stroke = the gap between the stacked fills. */}
          <Bar dataKey="gap" stackId="col" fill={MINT} stroke={SURFACE} strokeWidth={2} radius={[6, 6, 0, 0]} {...anim} />
        </BarChart>
      </div>
      <p className="mt-1 flex items-baseline gap-1.5 text-xs text-muted">
        {lowest === null ? (
          "No lower price in your window yet"
        ) : (
          <>
            <span aria-hidden className="size-2 shrink-0 translate-y-px rounded-[2px] bg-mint" />
            <span>
              Gap <span className="num text-fg">{formatTusdc(gap ?? BigInt(0))}</span>
              {back < (gap ?? BigInt(0)) ? (
                <>
                  , rebate capped at <span className="num text-fg">{formatTusdc(back)}</span>
                </>
              ) : (
                " tUSDC, all of it back"
              )}
            </span>
          </>
        )}
      </p>
      <p className="sr-only">{summary}</p>
    </figure>
  );
}
