// Pure class-string helpers shared by the ui primitives and older components. No React, safe anywhere.

/** Joins truthy class names. Later classes do not override earlier ones: avoid passing conflicting utilities. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/** The brief's ease, for motion: [0.22, 1, 0.36, 1]. */
export const EASE = [0.22, 1, 0.36, 1] as const;

export type ButtonVariant = "primary" | "arrow" | "ghost" | "outline";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "group inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium " +
  "transition-[translate,transform,background-color,border-color,color,box-shadow] duration-200 ease-out-expo " +
  "not-disabled:hover:-translate-y-0.5 motion-reduce:translate-none motion-reduce:transform-none " +
  "disabled:cursor-not-allowed disabled:opacity-40";

const VARIANT: Record<ButtonVariant, string> = {
  // Ember fill with ink text (6.3:1); white on ember would fail AA.
  primary: "bg-ember text-ink font-semibold not-disabled:hover:bg-ember-soft not-disabled:hover:shadow-ember",
  // two26-style: light pill, arrow in an ember circle at the right end.
  arrow: "bg-fg text-ink font-semibold not-disabled:hover:bg-white",
  ghost: "text-fg not-disabled:hover:bg-fg/6",
  outline: "border border-hairline-strong text-fg not-disabled:hover:border-fg/40 not-disabled:hover:bg-fg/4",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 px-3.5 text-[13px]",
  md: "h-10 px-5 text-sm",
  lg: "h-12 px-6 text-[15px]",
};

// The arrow variant keeps a tight right edge so the circle sits inside the pill.
const ARROW_SIZE: Record<ButtonSize, string> = {
  sm: "h-8 pl-3.5 pr-1 text-[13px]",
  md: "h-10 pl-5 pr-1.5 text-sm",
  lg: "h-12 pl-6 pr-1.5 text-[15px]",
};

/** Class string of a Button, for elements that cannot use <Button> (e.g. TxButton's className prop). */
export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cx(BASE, VARIANT[variant], variant === "arrow" ? ARROW_SIZE[size] : SIZE[size], className);
}

/** Text input / number input on the dark theme. */
export const INPUT_CLASS =
  "rounded-input border border-hairline-strong bg-fg/[0.03] px-3 py-1.5 text-sm text-fg num placeholder:text-muted " +
  "transition-colors hover:border-fg/30 disabled:cursor-not-allowed disabled:opacity-50";
