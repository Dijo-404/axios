"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import { Burst } from "@/components/ui/Burst";
import { cx, EASE } from "@/components/ui/styles";
import { formatTusdc } from "@/lib/format";

// Writes go to React's own text node, so React's later renders still land on it (same as Stat).
function write(el: HTMLElement | null, text: string) {
  if (el?.firstChild) el.firstChild.nodeValue = text;
}

/** tUSDC amount that counts up from 0.00 in 0.8 s when it mounts. The HTML always holds the final value. */
export function CountUp({ value }: { value: bigint }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const final = formatTusdc(value);
  // Start value before the first paint, so the final number never flashes first.
  useLayoutEffect(() => {
    if (!reduce) write(ref.current, "0.00");
  }, [reduce, final]);
  useEffect(() => {
    const el = ref.current;
    if (reduce) return write(el, final);
    const c = animate(0, Number(value) / 1e6, {
      duration: 0.8,
      ease: EASE,
      onUpdate: (v) => write(el, v.toFixed(2)),
      onComplete: () => write(el, final),
    });
    return () => c.stop();
  }, [reduce, value, final]);
  return <span ref={ref}>{final}</span>;
}

/**
 * Success moment for a confirmed claim: a Burst over the parent (which must be `relative`) and a "+X.XX tUSDC claimed"
 * chip that counts up (`className` places the chip, e.g. a top margin). Nothing shows until `claim` is set.
 */
export function ClaimedFlash({ claim, className }: { claim: { signature: string; amount: bigint } | null; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <>
      <Burst trigger={claim?.signature ?? null} />
      {/* Always mounted, so screen readers announce the chip when it appears. */}
      <p role="status">
        {claim && (
          <motion.span
            key={claim.signature}
            initial={reduce ? false : { opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE }}
            className={cx("inline-flex items-baseline gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-sm text-white", className)}
          >
            <span className="num text-base">
              +<CountUp value={claim.amount} />
            </span>
            <span className="font-mono text-xs text-white/80">tUSDC claimed</span>
          </motion.span>
        )}
      </p>
    </>
  );
}

/** Gentle mint pulse around a claimable card (parent `relative`, same radius via className). Off under reduced motion. */
export function MintPulse({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <motion.span
      aria-hidden
      className={cx("pointer-events-none absolute -inset-1 border-2 border-mint", className)}
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: [0, 0.9, 0], scale: [0.985, 1, 1.02] }}
      transition={{ duration: 2.4, ease: EASE, repeat: Infinity, repeatDelay: 0.4 }}
    />
  );
}
