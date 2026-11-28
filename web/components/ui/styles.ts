// Pure class-string helpers shared by the ui primitives and older components. No React, safe anywhere.

/** Joins truthy class names. Later classes do not override earlier ones: avoid passing conflicting utilities. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/** The brief's ease, for motion: [0.22, 1, 0.36, 1]. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** `outline` is the older name of `secondary`; both render the same. */
export type ButtonVariant = "primary" | "arrow" | "secondary" | "outline" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "group inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium " +
  "transition-[translate,transform,background-color,border-color,color,box-shadow] duration-200 ease-out-expo " +
  "not-disabled:hover:-translate-y-0.5 motion-reduce:translate-none motion-reduce:transform-none " +
  "disabled:cursor-not-allowed disabled:opacity-40";

// cta / on-cta / surface / fg are contextual: ink pill on cream and light tones, cream pill on dark tones.
const SECONDARY =
  "border border-hairline-strong bg-surface text-fg not-disabled:hover:border-fg/40 not-disabled:hover:shadow-lift";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-cta text-on-cta not-disabled:hover:bg-cta/85 not-disabled:hover:shadow-lift",
  // two26-style: the same pill with the arrow in a coral circle at the right end.
  arrow: "bg-cta text-on-cta not-disabled:hover:bg-cta/85 not-disabled:hover:shadow-lift",
  secondary: SECONDARY,
  outline: SECONDARY,
  ghost: "text-fg not-disabled:hover:bg-fg/6",
};

// md and lg meet the 44px touch target; sm (36px) is for dense table rows.
const SIZE: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-[13px]",
  md: "h-11 px-5 text-sm",
  lg: "h-13 px-7 text-[15px]",
};

// The arrow variant keeps a tight right edge so the circle sits inside the pill.
const ARROW_SIZE: Record<ButtonSize, string> = {
  sm: "h-9 pl-4 pr-1.5 text-[13px]",
  md: "h-11 pl-5 pr-1.5 text-sm",
  lg: "h-13 pl-7 pr-2 text-[15px]",
};

/** Class string of a Button, for elements that cannot use <Button> (e.g. TxButton's className prop). */
export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cx(BASE, VARIANT[variant], variant === "arrow" ? ARROW_SIZE[size] : SIZE[size], className);
}

/** Text / number input: white field, warm hairline, ink text (also legible inside a tone-* surface). */
export const INPUT_CLASS =
  "rounded-input border border-hairline-strong bg-card px-3 py-1.5 text-sm text-ink num placeholder:text-ink/60 " +
  "transition-colors hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-50";
