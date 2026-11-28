"use client";

import { useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cx, EASE } from "./styles";

const noop = () => () => {};

const COLORS = ["#FF7759", "#A4D4C5", "#E8B94A"]; // coral, mint, ochre
const COUNT = 20;

// A fixed spread (even angles plus a fixed wobble), so server and client agree and render stays pure.
const PARTICLES = Array.from({ length: COUNT }, (_, i) => {
  const angle = (i / COUNT) * Math.PI * 2 + (((i * 47) % 23) - 11) * (Math.PI / 180);
  const dist = 80 + ((i * 37) % 70);
  const bar = i % 3 === 0;
  const size = 8 + (i % 4) * 2.5;
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    w: bar ? 5 : size,
    h: bar ? 15 : size,
    radius: bar ? 2 : 999,
    rotate: ((i * 67) % 240) - 120,
    color: COLORS[i % COLORS.length],
  };
});

/**
 * One-shot celebratory burst (coral, mint, ochre), about 900 ms, from the centre of its box. It fires when `trigger`
 * becomes a new truthy value (e.g. the claim's transaction signature), and once after hydration if it is already truthy.
 * Place it inside a `relative` parent; it fills that parent (absolute inset-0), never takes pointer events, and is
 * aria-hidden (announce the success in text). Renders nothing on the server and under reduced motion.
 */
export function Burst({ trigger, className }: { trigger: string | number | boolean | null | undefined; className?: string }) {
  const reduce = useReducedMotion();
  // Server and hydration render nothing, so the markup never depends on the motion preference.
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  if (!trigger || reduce || !hydrated) return null;
  // A new key remounts the particles, which replays the animation.
  return <Particles key={String(trigger)} className={className} />;
}

function Particles({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cx("pointer-events-none absolute inset-0 z-10 overflow-visible", className)}>
      <motion.span
        className="absolute left-1/2 top-1/2 -ml-8 -mt-8 size-16 rounded-full border-2 border-coral"
        initial={{ scale: 0.3, opacity: 0.9 }}
        animate={{ scale: 2.4, opacity: 0 }}
        transition={{ duration: 0.7, ease: EASE }}
      />
      {PARTICLES.map((p, i) => (
        <motion.span
          key={i}
          className="absolute left-1/2 top-1/2"
          style={{ width: p.w, height: p.h, marginLeft: -p.w / 2, marginTop: -p.h / 2, borderRadius: p.radius, background: p.color }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: [0, p.x, p.x * 1.08],
            // A little fall at the end, like confetti.
            y: [0, p.y, p.y + 18],
            scale: [0, 1, 0.6],
            opacity: [1, 1, 0],
            rotate: [0, p.rotate, p.rotate * 1.3],
          }}
          transition={{ duration: 0.9, ease: EASE, times: [0, 0.55, 1] }}
        />
      ))}
    </span>
  );
}
