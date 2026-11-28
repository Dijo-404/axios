import { cx } from "./styles";

/**
 * Loading placeholder: a warm block with a sheen (globals.css `skeleton`), sized by `className`
 * (e.g. "h-8 w-40", "h-48 w-full rounded-card"). Default radius 12px. Colours follow the surface, so it also works
 * inside a Panel tone. Static under reduced motion. aria-hidden: put one role="status" text such as
 * <span className="sr-only">Loading receipts</span> next to a group of skeletons.
 */
export function Skeleton({ className }: { className?: string }) {
  // cx does not resolve conflicts, so the default radius steps aside when the caller sets one.
  return <span aria-hidden className={cx("skeleton block", !className?.includes("rounded") && "rounded-input", className)} />;
}
