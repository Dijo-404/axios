"use client";

import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CostPoint } from "./cost";

// Bigints become numbers only here, for plotting.
const tusdc = (base: bigint) => Number(base) / 1e6;

// Contextual tokens, so the chart follows the surface it sits on (ink on lavender or cream).
const INK = "var(--color-fg)";
const MUTED = "var(--color-muted)";
const TICK = { fill: MUTED, fontSize: 12, fontFamily: "var(--font-mono)" };

/** Step chart of total exposure cost(p) over candidate prices, with a line at the proposed price. */
export function CostChart({ curve, proposed, loading }: { curve: CostPoint[]; proposed: bigint | null; loading?: boolean }) {
  if (curve.length === 0)
    return <p className="text-sm text-muted">{loading ? "Loading the cost curve…" : "No product loaded, so no cost curve."}</p>;
  const data = curve.map((c) => ({ price: tusdc(c.price), cost: tusdc(c.cost) }));
  const at = proposed === null ? undefined : curve.find((c) => c.price === proposed);
  // Five evenly spaced price ticks, so the last two never collide at the right edge.
  const lo = data[0].price;
  const hi = data[data.length - 1].price;
  const ticks = hi > lo ? [0, 1, 2, 3, 4].map((k) => lo + ((hi - lo) * k) / 4) : [lo];
  return (
    <figure className="flex flex-col gap-3">
      {/* Fixed height: a ResponsiveContainer without a sized parent renders 0 px. */}
      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 16, right: 24, bottom: 22, left: 0 }}>
            <CartesianGrid stroke="var(--color-hairline)" vertical={false} />
            <XAxis
              dataKey="price"
              type="number"
              domain={["dataMin", "dataMax"]}
              ticks={ticks}
              tickFormatter={(v: number) => v.toFixed(2)}
              tick={TICK}
              tickLine={false}
              axisLine={{ stroke: "var(--color-hairline-strong)" }}
              label={{ value: "candidate price (tUSDC)", position: "insideBottom", offset: -14, ...TICK }}
            />
            <YAxis
              tickFormatter={(v: number) => v.toFixed(2)}
              width={48}
              tick={TICK}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              formatter={(v) => [`${Number(v).toFixed(2)} tUSDC`, "exposure"]}
              labelFormatter={(v) => `at ${Number(v).toFixed(2)} tUSDC`}
              cursor={{ stroke: INK, strokeDasharray: "3 3" }}
              contentStyle={{
                background: "var(--color-cream)",
                border: "1px solid var(--color-hairline-strong)",
                borderRadius: 12,
                fontFamily: "var(--font-mono)",
                fontSize: 12,
                color: "var(--color-ink)",
              }}
              itemStyle={{ color: "var(--color-ink)" }}
            />
            <Area
              type="stepAfter"
              dataKey="cost"
              stroke={INK}
              strokeWidth={2}
              fill="var(--color-coral)"
              fillOpacity={0.5}
              dot={false}
              activeDot={{ r: 5, fill: "var(--color-coral)", stroke: INK, strokeWidth: 2 }}
              isAnimationActive={false}
            />
            {proposed !== null && (
              <ReferenceLine
                x={tusdc(proposed)}
                stroke={INK}
                strokeDasharray="4 4"
                ifOverflow="extendDomain"
                label={{
                  value: `proposed ${tusdc(proposed).toFixed(2)}`,
                  position: "insideTopRight",
                  ...TICK,
                  fill: INK,
                }}
              />
            )}
            {at && (
              <ReferenceDot
                x={tusdc(at.price)}
                y={tusdc(at.cost)}
                r={6}
                fill="var(--color-coral)"
                stroke={INK}
                strokeWidth={2}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="text-xs text-muted">
        Exposure if the price were cut to each candidate.{proposed !== null && " Dashed line: the proposed price."}
      </figcaption>
    </figure>
  );
}
