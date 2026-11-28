import Link from "next/link";
import { cx } from "@/components/ui/styles";

/** Wordmark linking to the landing page. The ember dot is the reserved rebate. */
export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cx("inline-flex items-center gap-2 rounded-full px-2 py-1", className)}>
      <span aria-hidden className="size-2 rounded-full bg-ember shadow-[0_0_12px_2px_rgb(255_90_31/0.6)]" />
      <span className="font-display text-xl font-extrabold uppercase leading-none tracking-[0.06em] text-fg">Axios</span>
    </Link>
  );
}

/** Network badge: every transaction in this app is on Solana devnet. */
export function DevnetBadge({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 font-mono text-[11px] text-warning",
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-warning" />
      devnet
    </span>
  );
}
