"use client";

import { createContext, useId, useRef, type ReactNode } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { cx } from "@/components/ui/styles";

/**
 * False until the card scrolls into view: plots mount (and so draw in) only when someone can see them.
 * Their sized container renders either way, so nothing shifts. True outside a ChartCard and under reduced motion.
 */
export const PlotInView = createContext(true);

export type LegendShape = "dot" | "diamond" | "line" | "dash" | "bar";
export type LegendItem = { label: string; color: string; shape?: LegendShape; value?: string };

/** Swatch drawn in the series colour; its shape repeats the mark's shape, so colour is never the only cue. */
export function Swatch({ color, shape = "dot" }: { color: string; shape?: LegendShape }) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className="size-3 shrink-0">
      {shape === "dot" && <circle cx="6" cy="6" r="5" fill={color} />}
      {shape === "diamond" && <path d="M6 .8 11.2 6 6 11.2.8 6z" fill={color} />}
      {shape === "line" && <rect x="0" y="5" width="12" height="2" rx="1" fill={color} />}
      {shape === "dash" && <path d="M0 6h4.5M7.5 6H12" stroke={color} strokeWidth="1.5" />}
      {shape === "bar" && <rect x="1" y="1" width="10" height="10" rx="2.5" fill={color} />}
    </svg>
  );
}

export function Legend({ items, className }: { items: LegendItem[]; className?: string }) {
  return (
    <ul className={cx("flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-body", className)}>
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-2">
          <Swatch color={it.color} shape={it.shape} />
          <span>{it.label}</span>
          {it.value && <span className="num text-fg">{it.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Live marker for charts that re-derive on a clock. The dot pulses only without prefers-reduced-motion. */
export function LiveBadge({ children = "Live" }: { children?: ReactNode }) {
  return (
    <span className="label-mono inline-flex items-center gap-1.5 text-[11px] text-muted">
      <span aria-hidden className="relative flex size-1.5">
        <span className="absolute inset-0 rounded-full bg-coral opacity-60 motion-safe:animate-ping" />
        <span className="relative size-1.5 rounded-full bg-coral" />
      </span>
      {children}
    </span>
  );
}

/** Designed empty / loading state: same footprint as the chart, a glyph, what is missing and what fills it. */
export function ChartEmpty({
  title,
  hint,
  glyph = "bars",
  className = "min-h-40 sm:min-h-56",
}: {
  title: string;
  hint?: string;
  glyph?: "bars" | "ring" | "line";
  className?: string;
}) {
  return (
    <div
      className={cx(
        "relative flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden rounded-input border border-hairline bg-surface-soft px-6 py-8 text-center",
        className,
      )}
    >
      <svg aria-hidden viewBox="0 0 48 48" className="size-11 text-hairline-strong" fill="none" stroke="currentColor" strokeWidth="1.5">
        {glyph === "ring" && <circle cx="24" cy="24" r="17" strokeWidth="5" />}
        {glyph === "bars" && <path d="M8 40h32M13 40V28M21 40V18M29 40V24M37 40V12" strokeLinecap="round" />}
        {glyph === "line" && <path d="M6 40h36M8 32h9v-8h9v6h8v-12h8" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <div className="max-w-[30ch]">
        <p className="text-sm font-medium text-fg">{title}</p>
        {hint && <p className="mt-1 text-[13px] leading-snug text-muted">{hint}</p>}
      </div>
    </div>
  );
}

/**
 * Card for one chart: title, a one-line "so what" caption, the plot, a legend, and a visually hidden summary that
 * screen readers get instead of the SVG. Pass `empty` to show a designed empty state in place of the plot.
 */
export function ChartCard({
  title,
  caption,
  summary,
  aside,
  legend,
  empty,
  ticks,
  className,
  children,
}: {
  title: string;
  /** What the reader should take away, in one line. */
  caption: ReactNode;
  /** Plain-text version of the data for assistive tech. */
  summary: string;
  /** Right side of the title row, e.g. <LiveBadge />. */
  aside?: ReactNode;
  legend?: LegendItem[];
  /** Rendered instead of the chart when set (e.g. a <ChartEmpty />). */
  empty?: ReactNode;
  ticks?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });
  const reduce = useReducedMotion();
  return (
    <figure
      ref={ref}
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-s`}
      className={cx("card flex min-w-0 flex-col gap-5 rounded-card p-5 sm:p-6", ticks && "corner-ticks", className)}
    >
      <figcaption className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={`${id}-t`} className="font-display text-xl font-medium tracking-[-0.03em] text-fg">
            {title}
          </h2>
          {aside && <span className="shrink-0">{aside}</span>}
        </div>
        <p className="text-sm leading-snug text-muted">{caption}</p>
      </figcaption>
      {empty ?? (
        <>
          {/* The SVG is decoration for assistive tech: the summary below carries the same numbers. */}
          <div aria-hidden className="min-w-0 flex-1">
            <PlotInView value={seen || !!reduce}>{children}</PlotInView>
          </div>
          {legend && legend.length > 0 && <Legend items={legend} />}
        </>
      )}
      <p id={`${id}-s`} className="sr-only">
        {summary}
      </p>
    </figure>
  );
}

/** Tooltip body shared by every chart: white card, hairline, 12px radius, mono numbers. */
export function TooltipCard({ title, rows }: { title?: string; rows: { color?: string; name: string; value: string }[] }) {
  return (
    <div className="min-w-40 rounded-input border border-hairline bg-card px-3 py-2.5 text-xs text-ink shadow-lift">
      {title && <p className="mb-1.5 font-mono text-[11px] text-muted">{title}</p>}
      <ul className="flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-body">
              {r.color && <Swatch color={r.color} />}
              {r.name}
            </span>
            <span className="num text-ink">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
