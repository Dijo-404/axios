import Link from "next/link";
import { cx } from "@/components/ui/styles";

/** Wordmark linking to the landing page. The coral dot is the reserved rebate. */
export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cx("inline-flex items-center gap-2 rounded-full px-2 py-1", className)}>
      <span aria-hidden className="size-2.5 rounded-full bg-coral ring-2 ring-coral/25" />
      <span className="font-display text-[22px] font-medium leading-none tracking-[-0.04em] text-fg">axios</span>
    </Link>
  );
}

/** Network badge: every transaction in this app is on Solana devnet. Mono, ochre tint, ink text (16:1). */
export function DevnetBadge({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-ochre bg-ochre-tint px-2.5 py-1 font-mono text-[11px] uppercase leading-none tracking-[0.08em] text-ink",
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-warning" />
      devnet
    </span>
  );
}
