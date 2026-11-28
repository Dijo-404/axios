"use client";

import { useId, type CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";
import { EASE } from "@/components/ui/styles";
import { clock } from "./chart";
import { span, windowShare } from "./logic";

/**
 * "If you buy now": buy, the protection window closing, the claim period ending, as a track with live clock times.
 * A schematic, not a scale: the durations are printed on it (see windowShare). Contextual colours, so it reads on the
 * coral guarantee card (white) and on light surfaces (ink).
 */
export function ProtectionTimeline({
  windowSecs,
  graceSecs,
  now,
  className,
}: {
  windowSecs: number;
  /** Merchant claim grace; null while it loads. */
  graceSecs: number | null;
  /** Unix seconds, null before hydration. */
  now: number | null;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const titleId = useId();
  const split = windowShare(windowSecs, graceSecs);
  const at = (offset: number) => (now === null ? "…" : clock(now + offset));
  const grid: CSSProperties = { gridTemplateColumns: `${split}fr ${1 - split}fr` };
  // Off (instant) under reduced motion: initial={false} renders the end state.
  const grow = (delay: number, duration: number) => ({
    initial: reduce ? false : { scaleX: 0 },
    whileInView: { scaleX: 1 },
    viewport: { once: true },
    transition: { delay, duration, ease: EASE },
  });
  const pop = (delay: number) => ({
    initial: reduce ? false : { scale: 0, opacity: 0 },
    whileInView: { scale: 1, opacity: 1 },
    viewport: { once: true },
    transition: { delay, duration: 0.35, ease: EASE },
  });

  return (
    <figure aria-labelledby={titleId} className={className}>
      <p id={titleId} className="text-sm text-fg">
        If you buy now
      </p>
      <p className="sr-only">
        {`Protected for ${span(windowSecs)}, until ${at(windowSecs)}. ` +
          (graceSecs === null ? "" : `Then ${span(graceSecs)} to claim, until ${at(windowSecs + graceSecs)}.`)}
      </p>

      <div aria-hidden className="mt-4 grid text-xs text-muted" style={grid}>
        <span className="text-center">{span(windowSecs)} protected</span>
        <span className="pl-2 text-center">{graceSecs === null ? "…" : `${span(graceSecs)} to claim`}</span>
      </div>

      <div aria-hidden className="relative mt-2 h-3">
        <motion.span
          {...grow(0.1, 0.6)}
          className="absolute top-1/2 left-0 h-1 origin-left -translate-y-1/2 rounded-full bg-fg"
          style={{ width: `${split * 100}%` }}
        />
        <motion.span
          {...grow(0.65, 0.3)}
          className="absolute top-1/2 right-0 h-1 origin-left -translate-y-1/2 rounded-full bg-fg/45"
          style={{ left: `calc(${split * 100}% + 4px)` }}
        />
        {/* You are here: the only node with a halo. */}
        <Node className="left-0 bg-fg ring-4 ring-fg/25" motionProps={pop(0)} />
        <Node className="bg-fg" style={{ left: `${split * 100}%` }} motionProps={pop(0.6)} />
        <Node className="left-full bg-fg/60" motionProps={pop(0.9)} />
      </div>

      <ol className="mt-3 grid text-sm" style={grid}>
        <li className="col-start-1 row-start-1">
          <span className="block text-fg">Buy now</span>
          <span className="num block text-xs text-muted">{at(0)}</span>
        </li>
        <li className="col-start-1 row-start-1 justify-self-end pr-2 text-right">
          <span className="block text-fg">Window closes</span>
          <span className="num block text-xs text-muted">{at(windowSecs)}</span>
        </li>
        <li className="col-start-2 row-start-1 justify-self-end text-right">
          <span className="block text-fg">Claim by</span>
          <span className="num block text-xs text-muted">{graceSecs === null ? "…" : at(windowSecs + graceSecs)}</span>
        </li>
      </ol>
    </figure>
  );
}

function Node({
  className,
  style,
  motionProps,
}: {
  className: string;
  style?: CSSProperties;
  motionProps: Record<string, unknown>;
}) {
  return (
    <motion.span
      {...motionProps}
      className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${className}`}
      style={style}
    />
  );
}
