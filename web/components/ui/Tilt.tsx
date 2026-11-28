"use client";

import type { PointerEvent, ReactNode } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";

const SPRING = { stiffness: 140, damping: 18, mass: 0.6 };

/**
 * Subtle 3D tilt toward a mouse pointer: `max` degrees at the edges (capped at 6), back to level on leave.
 * Mouse only; level under reduced motion. Give it the layout classes (e.g. h-full) the card needs.
 */
export function Tilt({
  children,
  max = 4,
  className,
}: {
  children: ReactNode;
  /** Degrees at the card's edge. Default 4, capped at 6. */
  max?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const rotateX = useSpring(0, SPRING);
  const rotateY = useSpring(0, SPRING);
  const deg = Math.min(max, 6);

  function move(e: PointerEvent<HTMLDivElement>) {
    if (reduce || e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    rotateY.set(((e.clientX - box.left) / box.width - 0.5) * 2 * deg);
    rotateX.set(-((e.clientY - box.top) / box.height - 0.5) * 2 * deg);
  }
  function leave() {
    rotateX.set(0);
    rotateY.set(0);
  }

  // At rest: no transform at all. Even rotate(0) puts the card in a 3D layer, which rasterises its text soft.
  const transform = useTransform([rotateX, rotateY], ([x, y]: number[]) =>
    Math.abs(x) < 0.01 && Math.abs(y) < 0.01 ? "none" : `perspective(1200px) rotateX(${x}deg) rotateY(${y}deg)`,
  );

  return (
    <div className={className} onPointerMove={move} onPointerLeave={leave}>
      <motion.div className="h-full" style={{ transform }}>
        {children}
      </motion.div>
    </div>
  );
}
