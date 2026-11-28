import type { ReactNode } from "react";
import { cx } from "./styles";

export type ChipStatus =
  | "open"
  | "claimable"
  | "settled"
  | "expired"
  | "closed"
  | "pending"
  | "failed"
  | "active"
  | "inactive";

const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

// Fill + border + text; the icon colour goes in --icon. Solid tints, so a chip reads the same on cream, white or a tone.
const MINT = "bg-mint-tint border-mint text-ink [--icon:var(--color-positive)]";
// ink/80, not text-body: body is contextual and turns white inside dark tones.
const QUIET = "bg-surface-card border-hairline-strong text-ink/80 [--icon:currentColor]";

// Icon + text + tinted fill, so colour is never the only signal. Text is ink or body on every tint (>= 9:1);
// the semantic colour is on the icon only (>= 4.1:1 on its tint).
const CHIP: Record<ChipStatus, { label: string; tone: string; icon: ReactNode }> = {
  open: {
    label: "Open",
    tone: "bg-coral-tint border-coral-soft text-ink [--icon:var(--color-coral-oxide)]",
    icon: <circle cx="8" cy="8" r="4.5" {...p} />,
  },
  claimable: { label: "Claimable", tone: MINT, icon: <path d="M8 3v7m-3-3 3 3 3-3M3.5 13h9" {...p} /> },
  settled: {
    label: "Settled",
    tone: "bg-surface-card border-hairline-strong text-ink [--icon:currentColor]",
    icon: <path d="m3.5 8.5 3 3 6-7" {...p} />,
  },
  expired: {
    label: "Expired",
    tone: QUIET,
    icon: (
      <>
        <circle cx="8" cy="8" r="5.5" {...p} />
        <path d="M8 5v3l2 1.5" {...p} />
      </>
    ),
  },
  closed: { label: "Closed", tone: QUIET, icon: <path d="m4.5 4.5 7 7m0-7-7 7" {...p} /> },
  pending: {
    label: "Pending",
    tone: "bg-ochre-tint border-ochre text-ink [--icon:var(--color-warning)]",
    icon: <circle cx="8" cy="8" r="5" strokeDasharray="2.2 2.2" {...p} />,
  },
  failed: {
    label: "Failed",
    tone: "bg-coral-tint border-coral-soft text-ink [--icon:var(--color-error)]",
    icon: <path d="M8 2.5 14 13H2zM8 6.5v3m0 1.75v.01" {...p} />,
  },
  active: { label: "Active", tone: MINT, icon: <circle cx="8" cy="8" r="3" fill="currentColor" /> },
  inactive: { label: "Inactive", tone: QUIET, icon: <path d="M4.5 8h7" {...p} /> },
};

/** Status pill with icon and text. `children` overrides the default label (e.g. "claimed by Claim Keeper"). */
export function StatusChip({ status, children, className }: { status: ChipStatus; children?: ReactNode; className?: string }) {
  const chip = CHIP[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        chip.tone,
        className,
      )}
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0 text-(--icon)">
        {chip.icon}
      </svg>
      {children ?? chip.label}
    </span>
  );
}
