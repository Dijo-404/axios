import type { CSSProperties } from "react";

// Buyer chart tokens, self-contained on purpose (web/components/charts may unify them later).
// Series order: ink, coral, teal, lavender, ochre, mint, peach.
export const SERIES = ["#0A0A0A", "#FF7759", "#1A3A3A", "#B8A4ED", "#E8B94A", "#A4D4C5", "#FFB084"] as const;
export const INK = SERIES[0];
export const CORAL = SERIES[1];
export const MINT = SERIES[5];
export const GRID = "#E7E1D3"; // hairline
export const TRACK = "#EBE6D6"; // surface-strong: the unfilled part of a ring
export const TICK = { fill: "#6A6A6A", fontSize: 11, fontFamily: "var(--font-mono)" };
export const DRAW_MS = 800;

export const TOOLTIP: CSSProperties = {
  background: "#FFFFFF",
  border: `1px solid ${GRID}`,
  borderRadius: 12,
  boxShadow: "none",
  padding: "8px 12px",
  fontFamily: "var(--font-mono)",
  fontSize: 12,
  color: INK,
};

/** Base units to a plotting number. Display text always goes through formatTusdc. */
export const tusdc = (base: bigint) => Number(base) / 1e6;

/** 24 h clock with seconds, e.g. "16:52:10". */
export const clock = (unixSecs: number) =>
  new Date(unixSecs * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
