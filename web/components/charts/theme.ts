"use client";

import { useState } from "react";
import { useReducedMotion } from "motion/react";

/**
 * Returns the previous value while its JSON is unchanged. Recharts replays its animation for every new array,
 * so live charts that re-derive on a clock would otherwise flicker. JSON-safe data only (no bigint).
 */
export function useStableData<T>(data: T): T {
  const key = JSON.stringify(data);
  const [kept, setKept] = useState({ key, data });
  if (kept.key !== key) setKept({ key, data });
  return kept.key === key ? kept.data : data;
}

/** Series colours, always assigned in this order (colour follows the entity, never its rank). */
export const SERIES = {
  ink: "#0A0A0A",
  coral: "#FF7759",
  teal: "#1A3A3A",
  lavender: "#B8A4ED",
  ochre: "#E8B94A",
  mint: "#A4D4C5",
  peach: "#FFB084",
} as const;

export const GRID = "#E7E1D3"; // hairline
export const BASELINE = "#D6CFBF"; // hairline-strong: the one axis line a chart keeps
export const MUTED = "#6A6A6A";
export const SURFACE = "#FFFFFF"; // the 2px ring around markers, so overlapping marks separate

/** Mono 11px muted ticks. */
export const TICK = { fill: MUTED, fontSize: 11, fontFamily: "var(--font-mono)" } as const;

/** Axis/grid defaults: hairline horizontal grid, no vertical lines, no tick marks, baseline only. */
export const GRID_PROPS = { stroke: GRID, vertical: false } as const;
export const X_AXIS = { tick: TICK, tickLine: false, axisLine: { stroke: BASELINE } } as const;
export const Y_AXIS = { tick: TICK, tickLine: false, axisLine: false, width: 44 } as const;

/** Draw-in animation for every chart: ~800 ms on the brief's ease; off under prefers-reduced-motion. */
export function useChartMotion() {
  const reduce = useReducedMotion();
  return {
    isAnimationActive: !reduce,
    animationDuration: 800,
    animationEasing: "cubic-bezier(0.22,1,0.36,1)" as const,
  };
}

/** Axis tick numbers: 2 decimals. Amount labels use formatTusdc (truncating) instead. */
export const num2 = (v: number) => v.toFixed(2);

/** Clock time for a unix-seconds tick: "14:05" (24 h, short enough for mono ticks) within a day, "14:05:30" within
 * 10 minutes (so neighbouring ticks differ), else "Nov 28". */
export function timeTick(spanSecs: number) {
  const opts: Intl.DateTimeFormatOptions =
    spanSecs < 600
      ? { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }
      : spanSecs < 86_400
        ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
        : { month: "short", day: "numeric" };
  return (t: number) => new Date(t * 1000).toLocaleString(undefined, opts);
}
