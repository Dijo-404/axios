"use client";

import { useEffect, useRef, type RefObject, type SVGProps } from "react";
import { motion, useMotionValue, useReducedMotion, useScroll, type MotionValue } from "motion/react";
import { EASE } from "./styles";

type PathProps = Pick<
  SVGProps<SVGPathElement>,
  "d" | "className" | "fill" | "stroke" | "strokeWidth" | "strokeOpacity" | "strokeLinecap" | "strokeLinejoin" | "vectorEffect" | "markerEnd"
>;

/**
 * An SVG <path> (place it inside an <svg>) that draws itself.
 * - mode "view" (default): draws once, in `duration` s, when it scrolls into view.
 * - mode "scroll": the drawn length follows the path's own pass through the viewport.
 * - `progress`: drive the drawn length (0..1) yourself, e.g. a section's scrollYProgress. Overrides `mode`.
 * Fully drawn under reduced motion. Uses stroke-dasharray, so the stroke itself cannot be dashed. Decorative:
 * without JavaScript a "view" or "scroll" path stays undrawn, so never carry meaning in it alone.
 */
export function DrawPath({
  mode = "view",
  progress,
  duration = 0.8,
  delay = 0,
  ...path
}: PathProps & { d: string; mode?: "view" | "scroll"; progress?: MotionValue<number>; duration?: number; delay?: number }) {
  const ref = useRef<SVGPathElement>(null);
  const reduce = useReducedMotion();
  // motion measures SVG targets too; its type only names HTMLElement.
  const { scrollYProgress } = useScroll({
    target: ref as unknown as RefObject<HTMLElement>,
    offset: ["start 0.9", "end 0.55"],
  });
  // Reduced motion: a value that starts where the server's HTML does (0) and jumps to fully drawn after hydration,
  // so the markup never depends on the media query (no hydration mismatch).
  const full = useMotionValue(0);
  useEffect(() => full.set(1), [full]);

  if (progress || mode === "scroll") {
    return <motion.path ref={ref} {...path} style={{ pathLength: reduce ? full : (progress ?? scrollYProgress) }} />;
  }
  return (
    <motion.path
      ref={ref}
      {...path}
      initial={{ pathLength: 0 }}
      whileInView={{ pathLength: 1 }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={reduce ? { duration: 0 } : { duration, delay, ease: EASE }}
    />
  );
}
