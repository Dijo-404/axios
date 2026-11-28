"use client";

import { ReactLenis } from "lenis/react";
import { useReducedMotion } from "motion/react";
import "lenis/dist/lenis.css";

/**
 * Lenis smooth scroll on the window (root mode, so `useLenis()` from "lenis/react" works anywhere below).
 * Landing layout only: app pages keep native scroll. Renders no DOM; off under reduced motion.
 */
export function SmoothScroll() {
  const reduce = useReducedMotion();
  // null on the server and false/true on the client; root mode renders no element, so hydration still matches.
  return reduce === false ? <ReactLenis root options={{ anchors: true, lerp: 0.1 }} /> : null;
}
