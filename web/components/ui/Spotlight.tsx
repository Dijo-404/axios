"use client";

import type { PointerEvent, ReactNode } from "react";
import { cx } from "./styles";

/**
 * A soft radial highlight that follows a mouse pointer over its child card. The position is written to CSS variables
 * (no React render per move). Give it the card's radius in `className` (e.g. rounded-feature) so the glow is clipped
 * to the same shape. Hover devices only; hidden under reduced motion. Decorative.
 */
export function Spotlight({
  children,
  className,
  color = "rgb(255 255 255 / 0.22)",
  size = 420,
}: {
  children: ReactNode;
  className?: string;
  /** Highlight colour at the centre. Default white at 22%, which reads on every tone and fades out on white cards. */
  color?: string;
  /** Diameter of the glow in px. Default 420. */
  size?: number;
}) {
  function move(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--spot-x", `${e.clientX - box.left}px`);
    e.currentTarget.style.setProperty("--spot-y", `${e.clientY - box.top}px`);
  }

  return (
    <div className={cx("group/spot relative", className)} onPointerMove={move}>
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 ease-out-expo group-hover/spot:opacity-100 motion-reduce:hidden"
        style={{
          background: `radial-gradient(${size / 2}px circle at var(--spot-x, 50%) var(--spot-y, 50%), ${color}, transparent 70%)`,
        }}
      />
    </div>
  );
}
