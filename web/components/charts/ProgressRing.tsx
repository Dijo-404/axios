"use client";

import { useContext, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { EASE } from "@/components/ui/styles";
import { PlotInView } from "./ChartCard";
import { GRID, SERIES } from "./theme";

/**
 * Radial progress: a hairline track and a rounded arc from 12 o'clock, clockwise. The arc draws in over 0.8 s
 * (instant under reduced motion); `live` values (a countdown) glide linearly into each tick instead.
 * The centre holds a big mono number and a caption.
 */
export function ProgressRing({
  value,
  centre,
  caption,
  color = SERIES.coral,
  size = 176,
  thickness = 14,
  live = false,
}: {
  /** 0 to 1; clamped. */
  value: number;
  centre: ReactNode;
  caption?: ReactNode;
  color?: string;
  size?: number;
  thickness?: number;
  live?: boolean;
}) {
  const reduce = useReducedMotion();
  const inView = useContext(PlotInView);
  const v = Math.min(1, Math.max(0, value));
  const r = (size - thickness) / 2;
  const c = size / 2;
  return (
    <div className="relative mx-auto shrink-0" style={{ width: size, height: size }}>
      <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90">
        <circle cx={c} cy={c} r={r} fill="none" stroke={GRID} strokeWidth={thickness} />
        {v > 0 && inView && (
          <motion.circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeLinecap="round"
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: v }}
            transition={reduce ? { duration: 0 } : live ? { duration: 0.8, ease: "linear" } : { duration: 0.8, ease: EASE }}
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center px-4 text-center">
        <div>
          {/* 32px at the default 176px size, scaled with the ring so a smaller ring keeps its numbers inside. */}
          <div className="font-mono leading-none tracking-[-0.04em] text-fg" style={{ fontSize: size / 5.5 }}>
            {centre}
          </div>
          {caption && <div className="mx-auto mt-1.5 max-w-[12ch] text-xs leading-tight text-muted">{caption}</div>}
        </div>
      </div>
    </div>
  );
}
