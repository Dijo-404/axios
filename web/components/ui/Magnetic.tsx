"use client";

import type { PointerEvent, ReactNode } from "react";
import { motion, useReducedMotion, useSpring } from "motion/react";
import { cx } from "./styles";

const SPRING = { stiffness: 220, damping: 18, mass: 0.5 };

/**
 * Pulls its child toward a mouse pointer, at most `strength` px at the edges, and springs back on leave.
 * The outer span keeps the hit area still; only the inner span moves. Mouse only; still under reduced motion.
 */
export function Magnetic({
  children,
  strength = 8,
  className,
}: {
  children: ReactNode;
  /** Largest offset in px. Default 8. */
  strength?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const x = useSpring(0, SPRING);
  const y = useSpring(0, SPRING);

  function move(e: PointerEvent<HTMLSpanElement>) {
    if (reduce || e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    x.set(((e.clientX - box.left) / box.width - 0.5) * 2 * strength);
    y.set(((e.clientY - box.top) / box.height - 0.5) * 2 * strength);
  }
  function leave() {
    x.set(0);
    y.set(0);
  }

  return (
    <span className={cx("inline-flex", className)} onPointerMove={move} onPointerLeave={leave}>
      <motion.span className="inline-flex w-full" style={{ x, y }}>
        {children}
      </motion.span>
    </span>
  );
}
