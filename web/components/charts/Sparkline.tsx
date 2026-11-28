"use client";

import { useMemo } from "react";
import { Line, LineChart, ResponsiveContainer, YAxis } from "recharts";
import { SERIES, SURFACE, useChartMotion, useStableData } from "./theme";

const MARGIN = { top: 6, right: 6, bottom: 6, left: 2 };

/**
 * Axis-free trend line for a stat card, last point marked in coral. Decorative: the caller states the numbers
 * in text, so the SVG is hidden from assistive tech. Fewer than 2 points render nothing.
 */
export function Sparkline({
  data: raw,
  step = false,
  color = SERIES.ink,
  className = "h-10",
}: {
  data: { x: number; y: number }[];
  step?: boolean;
  color?: string;
  className?: string;
}) {
  const motion = useChartMotion();
  const data = useStableData(raw);
  const domain = useMemo(() => {
    const ys = data.map((d) => d.y);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const pad = hi === lo ? Math.max(1, hi * 0.1) : (hi - lo) * 0.2;
    return [lo - pad, hi + pad];
  }, [data]);
  if (data.length < 2) return null;
  const last = data.length - 1;
  return (
    <div aria-hidden className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={MARGIN} accessibilityLayer={false}>
          <YAxis hide domain={domain} />
          <Line
            dataKey="y"
            type={step ? "stepAfter" : "monotone"}
            stroke={color}
            strokeWidth={1.5}
            {...motion}
            dot={(p: { cx?: number; cy?: number; index?: number }) =>
              p.index === last && p.cx != null && p.cy != null ? (
                <circle key="end" cx={p.cx} cy={p.cy} r={4} fill={SERIES.coral} stroke={SURFACE} strokeWidth={2} />
              ) : (
                <g key={p.index} />
              )
            }
            activeDot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
