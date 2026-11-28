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

// Icon + text on every chip, so colour is never the only signal.
const CHIP: Record<ChipStatus, { label: string; tone: string; icon: ReactNode }> = {
  open: { label: "Open", tone: "text-ember-soft bg-ember/12 border-ember/30", icon: <circle cx="8" cy="8" r="4.5" {...p} /> },
  claimable: {
    label: "Claimable",
    tone: "text-positive bg-positive/12 border-positive/30",
    icon: <path d="M8 3v7m-3-3 3 3 3-3M3.5 13h9" {...p} />,
  },
  settled: { label: "Settled", tone: "text-fg bg-fg/8 border-hairline-strong", icon: <path d="m3.5 8.5 3 3 6-7" {...p} /> },
  expired: {
    label: "Expired",
    tone: "text-muted bg-fg/5 border-hairline",
    icon: (
      <>
        <circle cx="8" cy="8" r="5.5" {...p} />
        <path d="M8 5v3l2 1.5" {...p} />
      </>
    ),
  },
  closed: { label: "Closed", tone: "text-muted bg-fg/5 border-hairline", icon: <path d="m4.5 4.5 7 7m0-7-7 7" {...p} /> },
  pending: {
    label: "Pending",
    tone: "text-warning bg-warning/12 border-warning/30",
    icon: <circle cx="8" cy="8" r="5" strokeDasharray="2.2 2.2" {...p} />,
  },
  failed: {
    label: "Failed",
    tone: "text-error bg-error/12 border-error/30",
    icon: <path d="M8 2.5 14 13H2zM8 6.5v3m0 1.75v.01" {...p} />,
  },
  active: { label: "Active", tone: "text-positive bg-positive/12 border-positive/30", icon: <circle cx="8" cy="8" r="3" fill="currentColor" /> },
  inactive: { label: "Inactive", tone: "text-muted bg-fg/5 border-hairline", icon: <path d="M4.5 8h7" {...p} /> },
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
      <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0">
        {chip.icon}
      </svg>
      {children ?? chip.label}
    </span>
  );
}
