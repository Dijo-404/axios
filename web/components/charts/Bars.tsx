"use client";

import { useCallback, useContext } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PlotInView, TooltipCard } from "./ChartCard";
import { BASELINE, GRID_PROPS, MUTED, SERIES, TICK, X_AXIS, Y_AXIS, useChartMotion, useStableData } from "./theme";

export type BarDatum = {
  key: string;
  /** Category. In vertical bars a " (" splits it onto two lines. */
  label: string;
  value: number;
  /** Direct label at the bar end and the tooltip value. */
  display: string;
  color?: string;
  /** Optional last tick line in ink, e.g. a verdict ("same item"). Vertical bars only. */
  sub?: string;
  /** Extra tooltip line, e.g. "3 receipts". */
  note?: string;
};

type TickProps = { x?: number | string; y?: number | string; payload?: { value: string; index: number } };
// Module constants: recharts re-derives its geometry (and replays the draw-in) when these props change identity.
const LABEL = { fontFamily: "var(--font-mono)", fontSize: 12, fill: SERIES.ink };
const MARGIN_V = { top: 22, right: 4, bottom: 0, left: 0 };
const MARGIN_H = { top: 0, right: 40, bottom: 0, left: 0 };
const RADIUS_V: [number, number, number, number] = [6, 6, 0, 0];
const RADIUS_H: [number, number, number, number] = [0, 6, 6, 0];
const AUTO_V: [number, string] = [0, "auto"];
const AUTO_H: [number, string] = [0, "dataMax"];
const FMT = { 0: (v: number) => v.toFixed(0), 2: (v: number) => v.toFixed(2) };
const BASE_AXIS = { stroke: BASELINE };

/**
 * Bars anchored to the baseline with 6px rounded data ends and a direct value label at each end.
 * Vertical by default (hairline grid, y ticks); `horizontal` lists categories down the left for long or many
 * labels, with no value axis because every bar carries its number.
 */
export function Bars({
  data: raw,
  decimals = 2,
  domain: rawDomain,
  unit,
  integer = false,
  horizontal = false,
  className = "h-56",
}: {
  data: BarDatum[];
  /** Value-axis tick decimals. */
  decimals?: 0 | 2;
  domain?: [number, number];
  /** Tooltip suffix, e.g. "tUSDC". */
  unit?: string;
  /** Counts: whole-number ticks only. */
  integer?: boolean;
  horizontal?: boolean;
  className?: string;
}) {
  const motion = useChartMotion();
  const inView = useContext(PlotInView);
  // Same content, same array: a 5 s re-derive must not replay the draw-in (or hide the labels while it runs).
  const data = useStableData(raw);
  const domain = useStableData(rawDomain);
  const subs = data.some((d) => d.sub);
  const twoLine = data.some((d) => d.label.includes(" ("));
  const band = 22 + (twoLine ? 14 : 0) + (subs ? 14 : 0);

  const tick = useCallback(({ x, y, payload }: TickProps) => {
    const d = payload ? data[payload.index] : undefined;
    if (!d) return <g />;
    const [head, rest] = d.label.split(" (");
    const lines: [string, boolean][] = [[head, false]];
    if (rest) lines.push([`(${rest}`, false]);
    if (d.sub) lines.push([d.sub, true]);
    return (
      <g transform={`translate(${x},${y})`}>
        {lines.map(([t, strong], i) => (
          <text key={i} x={0} y={12 + i * 14} textAnchor="middle" {...TICK} fill={strong ? SERIES.ink : MUTED}>
            {t}
          </text>
        ))}
      </g>
    );
  }, [data]);

  return (
    <div className={className}>
      {inView && (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout={horizontal ? "vertical" : "horizontal"}
            margin={horizontal ? MARGIN_H : MARGIN_V}
            barCategoryGap={horizontal ? "22%" : "10%"}
            accessibilityLayer={false}
          >
            {horizontal ? (
              <>
                <XAxis type="number" hide domain={domain ?? AUTO_H} allowDecimals={!integer} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={78}
                  tick={TICK}
                  tickLine={false}
                  axisLine={BASE_AXIS}
                  interval={0}
                />
              </>
            ) : (
              <>
                <CartesianGrid {...GRID_PROPS} />
                <XAxis dataKey="key" {...X_AXIS} interval={0} height={band} tick={tick} />
                <YAxis {...Y_AXIS} tickFormatter={FMT[decimals]} domain={domain ?? AUTO_V} allowDecimals={!integer} />
              </>
            )}
            <Tooltip
              cursor={{ fill: "rgb(10 10 10 / 0.04)", radius: 6 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as BarDatum | undefined) : undefined;
                if (!d) return null;
                const rows: { color?: string; name: string; value: string }[] = [
                  { color: d.color ?? SERIES.ink, name: d.sub ?? d.label, value: unit ? `${d.display} ${unit}` : d.display },
                ];
                if (d.note) rows.push({ name: d.note, value: "" });
                return <TooltipCard title={d.sub ? d.label : undefined} rows={rows} />;
              }}
            />
            <Bar dataKey="value" radius={horizontal ? RADIUS_H : RADIUS_V} maxBarSize={horizontal ? 22 : 56} {...motion}>
              {data.map((d) => (
                <Cell key={d.key} fill={d.color ?? SERIES.ink} />
              ))}
              <LabelList dataKey="display" position={horizontal ? "right" : "top"} offset={8} style={LABEL} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
