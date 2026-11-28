"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";

/**
 * Statement whose words fill in as it scrolls through the viewport. Words start at 60% opacity (>= 3:1 for large
 * text on every tone used here) and reach full; under reduced motion a CSS !important pins them at full.
 */
export function FillText({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = text.split(" ");
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => (
        <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
          {w}
        </Word>
      ))}
    </p>
  );
}

function Word({ progress, range, children }: { progress: MotionValue<number>; range: [number, number]; children: string }) {
  const opacity = useTransform(progress, range, [0.6, 1]);
  return (
    <>
      <motion.span style={{ opacity }} className="motion-reduce:opacity-100!">
        {children}
      </motion.span>{" "}
    </>
  );
}
