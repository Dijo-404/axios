"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { animate, useInView, useReducedMotion } from "motion/react";
import { formatTusdc } from "@/lib/format";
import { cx, EASE } from "./styles";

type StatProps = {
  label: ReactNode;
  /** bigint = tUSDC base units (6 decimals, shown truncated like formatTusdc); number = display units; null = "—". */
  value: bigint | number | null;
  /** Unit after the number, e.g. "tUSDC". */
  unit?: string;
  /** Decimals for a number value (bigint values always show 2). */
  decimals?: number;
  /** Count up to the value when it scrolls into view, and between later values. Off under reduced motion. */
  ticker?: boolean;
  size?: "md" | "lg";
  className?: string;
};

// Writes go to React's own text node (nodeValue), so React's later updates still land on it.
function write(el: HTMLElement | null, text: string) {
  if (el?.firstChild) el.firstChild.nodeValue = text;
}

/** Big mono number with a label. The rendered HTML always holds the final value; the ticker only animates it. */
export function Stat({ label, value, unit, decimals = 2, ticker = false, size = "md", className }: StatProps) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const from = useRef(0);

  const final = value === null ? "—" : typeof value === "bigint" ? formatTusdc(value) : value.toFixed(decimals);
  const target = value === null ? null : typeof value === "bigint" ? Number(value) / 1e6 : value;
  const places = typeof value === "bigint" ? 2 : decimals;
  const animated = ticker && !reduce && target !== null;

  // Below the fold: show the start value before the first paint, so the count-up does not flash the final value.
  useLayoutEffect(() => {
    if (animated && !inView) write(ref.current, (0).toFixed(places));
  }, [animated, inView, places]);

  useEffect(() => {
    const el = ref.current;
    // Not animating: make sure a stopped count-up does not leave an old number behind.
    if (!animated || target === null) return write(el, final);
    if (!inView) return;
    const controls = animate(from.current, target, {
      duration: 1.1,
      ease: EASE,
      onUpdate: (v) => write(el, v.toFixed(places)),
      onComplete: () => write(el, final),
    });
    from.current = target;
    return () => controls.stop();
  }, [animated, inView, target, final, places]);

  return (
    <div className={cx("flex flex-col-reverse gap-1.5", className)}>
      <p
        className={cx(
          "num font-light leading-none tracking-tight text-fg",
          size === "lg" ? "text-5xl sm:text-6xl" : "text-3xl",
        )}
      >
        <span ref={ref}>{final}</span>
        {unit && <span className="ml-2 text-sm font-normal tracking-normal text-muted">{unit}</span>}
      </p>
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}
