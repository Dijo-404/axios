import type { ReactNode } from "react";
import type { PublicKey } from "@solana/web3.js";
import { Panel } from "@/components/ui/Panel";
import { buttonClass, cx, INPUT_CLASS } from "@/components/ui/styles";
import { addressUrl } from "@/lib/explorer";
import { shortKey } from "@/lib/format";

// Mapped onto the ui primitives' styles (components/ui/styles.ts). sm (36px) is for dense table rows only.
export const BTN = buttonClass({ variant: "secondary" });
export const BTN_SM = buttonClass({ variant: "secondary", size: "sm" });
export const BTN_PRIMARY = buttonClass();
export const INPUT = `h-11 w-full min-w-0 flex-1 ${INPUT_CLASS}`;

export function Card({
  title,
  aside,
  ticks,
  children,
  className,
}: {
  title: string;
  /** Right side of the title row, e.g. a row count. */
  aside?: ReactNode;
  ticks?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Panel ticks={ticks} className={cx("flex flex-col", className)}>
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl font-medium tracking-[-0.03em]">{title}</h2>
        {aside && <span className="shrink-0 whitespace-nowrap">{aside}</span>}
      </div>
      {children}
    </Panel>
  );
}

/** Solid tints: ink text on all of them (>= 15:1), so a chip reads the same on white, cream or a tone. */
const TINT = {
  mint: "bg-mint-tint border-mint",
  lavender: "bg-lavender-tint border-lavender",
  peach: "bg-peach-tint border-peach",
  coral: "bg-coral-tint border-coral-soft",
  ochre: "bg-ochre-tint border-ochre",
  quiet: "bg-surface-card border-hairline-strong",
} as const;
export type Tint = keyof typeof TINT;

/** Text chip on a solid tint. The text carries the meaning; the colour only groups. */
export function Chip({
  tint,
  mono,
  title,
  children,
}: {
  tint: Tint;
  mono?: boolean;
  title?: string;
  children: ReactNode;
}) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium text-ink",
        mono && "font-mono text-[11px] tracking-[0.02em]",
        TINT[tint],
      )}
    >
      {children}
    </span>
  );
}

/** shortKey linked to the explorer, full key in the tooltip, optional role label. */
export function KeyLink({ pubkey, label }: { pubkey: PublicKey | string; label?: string | null }) {
  const key = pubkey.toString();
  return (
    <span className="whitespace-nowrap">
      <a
        href={addressUrl(key)}
        target="_blank"
        rel="noreferrer"
        title={key}
        className="font-mono text-[13px] text-fg underline decoration-fg/30 underline-offset-4 hover:decoration-fg"
      >
        {shortKey(key)}
      </a>
      {label && <span className="ml-1.5 text-muted">{label}</span>}
    </span>
  );
}

/** Explorer link in mono with a small north-east arrow. */
export function TxLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[13px] text-fg underline decoration-fg/30 underline-offset-4 hover:decoration-fg"
    >
      {children}
      <span aria-hidden className="text-muted no-underline">
        ↗
      </span>
    </a>
  );
}

/** Callout on a solid tint: icon + ink text. */
export function Note({
  tint,
  icon,
  children,
  role,
}: {
  tint: Tint;
  icon: ReactNode;
  children: ReactNode;
  role?: "status";
}) {
  return (
    <div
      role={role}
      className={cx("flex items-start gap-3 rounded-card border px-4 py-3 text-sm text-ink", TINT[tint])}
    >
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="mt-0.5 size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {icon}
      </svg>
      <div>{children}</div>
    </div>
  );
}

/** Labelled input slot: visible label (with unit), then a hint, or the error in its place when set. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cx("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-sm font-medium text-fg">{label}</span>
      {/* Row wrapper: INPUT is flex-1, which would collapse its height in a column. */}
      <span className="flex">{children}</span>
      {error ? (
        <span className="text-xs text-error">{error}</span>
      ) : (
        hint && <span className="text-xs text-muted">{hint}</span>
      )}
    </label>
  );
}

export function ErrorLine({ error }: { error: Error | null }) {
  return error ? <p className="mt-3 text-sm text-error">{error.message}</p> : null;
}

/** Table placeholder row (loading / empty). */
export function EmptyRow({ cols, children }: { cols: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={cols} className="py-8 text-center text-muted">
        {children}
      </td>
    </tr>
  );
}
