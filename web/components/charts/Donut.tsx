"use client";

import { useMemo, useContext } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { GRID, useChartMotion, useStableData } from "./theme";
import { PlotInView, TooltipCard } from "./ChartCard";

export type DonutSlice = {
  key: string;
  label: string;
  /** Plot value (any unit); `display` is what people read. */
  value: number;
  display: string;
  color: string;
};

/**
 * Donut, 70% inner radius, 2° gaps and 6px rounded ends, drawn clockwise from 12 o'clock.
 * The centre holds the headline: a big mono number and a one-line caption. All-zero data draws the bare track.
 */
export function Donut({
  slices: raw,
  centre,
  className = "h-52",
}: {
  slices: DonutSlice[];
  centre: { value: string; caption: string };
  className?: string;
}) {
  const motion = useChartMotion();
  const inView = useContext(PlotInView);
  const slices = useStableData(raw);
  const shown = useMemo(() => slices.filter((s) => s.value > 0), [slices]);
  const total = shown.reduce((a, s) => a + s.value, 0);
  const track = shown.length === 0;
  return (
    <div className={`relative ${className}`}>
      {inView && (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie
              data={track ? [{ key: "track", label: "", value: 1, display: "", color: GRID }] : shown}
              dataKey="value"
              nameKey="label"
              innerRadius="70%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              paddingAngle={shown.length > 1 ? 2 : 0}
              cornerRadius={6}
              stroke="none"
              // The plot sits inside aria-hidden (the card's summary carries the numbers), so keep it out of the tab order.
              rootTabIndex={-1}
              {...motion}
              isAnimationActive={motion.isAnimationActive && !track}
            >
              {(track ? [{ key: "track", color: GRID }] : shown).map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
            {!track && (
              <Tooltip
                cursor={false}
                isAnimationActive={false}
                content={({ active, payload }) => {
                  const s = active ? (payload?.[0]?.payload as DonutSlice | undefined) : undefined;
                  if (!s) return null;
                  const pct = total > 0 ? ((s.value / total) * 100).toFixed(1) : "0.0";
                  return <TooltipCard rows={[{ color: s.color, name: s.label, value: `${s.display} (${pct}%)` }]} />;
                }}
              />
            )}
          </PieChart>
        </ResponsiveContainer>
      )}
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="font-mono text-[1.75rem] leading-none tracking-[-0.04em] text-fg sm:text-[2rem]">{centre.value}</p>
          <p className="mt-1.5 text-xs text-muted">{centre.caption}</p>
        </div>
      </div>
    </div>
  );
}
