import type { ReactNode } from "react";
import { cx } from "./styles";

type Tone = "ink" | "ember" | "glass";

const TONE: Record<Tone, string> = {
  ink: "border border-hairline-strong bg-ink text-fg shadow-lg",
  ember: "border border-ember bg-ember text-ink",
  glass: "glass text-fg",
};

/** Pill tag. `tilt` rotates it in degrees (two26-style overlap on a headline); omitted keeps it level. */
export function Tag({
  children,
  tone = "ink",
  tilt,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  tilt?: number;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium",
        TONE[tone],
        className,
      )}
      style={tilt ? { rotate: `${tilt}deg` } : undefined}
    >
      {children}
    </span>
  );
}
