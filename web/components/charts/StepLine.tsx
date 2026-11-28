"use client";

import { useMemo, useContext } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PlotInView, TooltipCard } from "./ChartCard";
import { GRID_PROPS, SERIES, SURFACE, TICK, X_AXIS, Y_AXIS, num2, timeTick, useChartMotion, useStableData } from "./theme";

export type MarkerShape = "circle" | "diamond";
export type LineRow = { x: number } & Record<string, number | string | null | undefined>;
export type LineSeries = {
  key: string;
  label: string;
  color: string;
  /** stepAfter (default) holds each value until the next one, like a price; linear joins observations. */
  type?: "stepAfter" | "linear";
  /** Marker per row; null draws none. Shapes differ per meaning, so markers never rely on colour. */
  marker?: (row: LineRow) => { shape: MarkerShape; color: string } | null;
  /** Tooltip name for a row, e.g. which source set this price. Defaults to `label`. */
  describe?: (row: LineRow) => string;
};

// Module constants: recharts re-derives its geometry (and replays the draw-in) when these props change identity.
const MARGIN = { top: 18, right: 20, bottom: 0, left: 0 };
const X_DOMAIN = ["dataMin", "dataMax"];
const Y_DOMAIN: [number, (max: number) => number] = [0, (max) => Math.ceil(max * 1.15 + 0.5)];
const CURSOR = { stroke: SERIES.ink, strokeOpacity: 0.25, strokeWidth: 1 };

type DotProps = { cx?: number; cy?: number; payload?: LineRow; index?: number };

function Marker({ cx, cy, shape, color }: { cx: number; cy: number; shape: MarkerShape; color: string }) {
  return shape === "diamond" ? (
    <path d={`M${cx} ${cy - 6.5}l6.5 6.5-6.5 6.5-6.5-6.5z`} fill={color} stroke={SURFACE} strokeWidth={2} />
  ) : (
    <circle cx={cx} cy={cy} r={4.5} fill={color} stroke={SURFACE} strokeWidth={2} />
  );
}

/**
 * Time-series lines over unix-second x values: 2px strokes, hairline grid, one y axis from 0.
 * `reference` draws a labelled horizontal line (e.g. the current price). `from` starts the time axis later than the
 * first row (earlier rows are clipped at the left edge), to zoom in on recent changes.
 */
export function StepLine({
  data: raw,
  series,
  reference,
  from,
  unit = "tUSDC",
  className = "h-64",
}: {
  data: LineRow[];
  series: LineSeries[];
  reference?: { y: number; label: string };
  from?: number;
  unit?: string;
  className?: string;
}) {
  const motion = useChartMotion();
  const inView = useContext(PlotInView);
  const data = useStableData(raw);
  const xs = data.map((d) => d.x);
  const span = xs.length ? Math.max(...xs) - (from ?? Math.min(...xs)) : 0;
  const xDomain = useMemo(
    () => (from === undefined ? X_DOMAIN : ([, max]: readonly [number, number]): [number, number] => [from, max]),
    [from],
  );
  const fmtX = useMemo(() => timeTick(span), [span]);
  const fmtFull = (t: number) => new Date(t * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className={className}>
      {inView && (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={MARGIN} accessibilityLayer={false}>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis
              dataKey="x"
              type="number"
              scale="time"
              domain={xDomain}
              allowDataOverflow={from !== undefined}
              tickFormatter={fmtX}
              tickCount={5}
              minTickGap={28}
              {...X_AXIS}
            />
            <YAxis {...Y_AXIS} domain={Y_DOMAIN} tickFormatter={num2} />
            <Tooltip
              isAnimationActive={false}
              cursor={CURSOR}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as LineRow | undefined) : undefined;
                if (!row) return null;
                const rows = series.flatMap((s) => {
                  const v = row[s.key];
                  if (typeof v !== "number") return [];
                  return [{ color: s.color, name: s.describe?.(row) ?? s.label, value: `${num2(v)} ${unit}` }];
                });
                return rows.length ? <TooltipCard title={fmtFull(row.x)} rows={rows} /> : null;
              }}
            />
            {reference && (
              <ReferenceLine
                y={reference.y}
                stroke={SERIES.ink}
                strokeOpacity={0.45}
                strokeDasharray="4 4"
                ifOverflow="extendDomain"
                label={{ value: reference.label, position: "insideBottomLeft", offset: 8, ...TICK, fill: SERIES.ink }}
              />
            )}
            {series.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                type={s.type ?? "stepAfter"}
                stroke={s.color}
                strokeWidth={2}
                connectNulls
                {...motion}
                dot={(p: DotProps) => {
                  const m = p.payload && s.marker ? s.marker(p.payload) : null;
                  const k = `${s.key}-${p.index}`;
                  return m && p.cx != null && p.cy != null ? (
                    <Marker key={k} cx={p.cx} cy={p.cy} shape={m.shape} color={m.color} />
                  ) : (
                    <g key={k} />
                  );
                }}
                activeDot={{ r: 5, fill: s.color, stroke: SURFACE, strokeWidth: 2 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
