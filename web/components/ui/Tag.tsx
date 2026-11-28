import type { ReactNode } from "react";
import { cx } from "./styles";

type Tone = "ink" | "coral" | "cream";

// Constant colours (not fg/surface), so a tag reads the same on cream and on any tone.
const TONE: Record<Tone, string> = {
  ink: "bg-ink text-white",
  coral: "bg-coral text-ink", // 7.6:1
  cream: "border border-hairline-strong bg-cream text-ink",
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
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium leading-none",
        TONE[tone],
        className,
      )}
      style={tilt ? { rotate: `${tilt}deg` } : undefined}
    >
      {children}
    </span>
  );
}
