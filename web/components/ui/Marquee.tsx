import { Children, type CSSProperties, type ReactNode } from "react";
import { cx } from "./styles";

/**
 * Infinite horizontal strip. Each child becomes a list item; the list is drawn twice and slides left by one copy,
 * so the loop has no seam. Pauses on hover. Reduced motion: one static, wrapped, centred copy.
 * The second copy is aria-hidden and inert, so screen readers and the Tab key meet each item once.
 */
export function Marquee({
  children,
  label,
  duration = 40,
  className,
}: {
  children: ReactNode;
  /** Accessible name of the list, e.g. "Built with". */
  label: string;
  /** Seconds for one full loop. Default 40. */
  duration?: number;
  className?: string;
}) {
  const items = Children.toArray(children);
  const copy = (hidden: boolean) => (
    <ul
      aria-label={hidden ? undefined : label}
      aria-hidden={hidden || undefined}
      inert={hidden}
      // Strip spacing is motion-safe only, so the static list keeps the page gutter (md:pr-16 would otherwise win).
      className={cx(
        "flex shrink-0 items-center motion-safe:gap-10 motion-safe:pr-10 md:motion-safe:gap-16 md:motion-safe:pr-16",
        hidden
          ? "motion-reduce:hidden"
          : "motion-reduce:mx-auto motion-reduce:w-full motion-reduce:max-w-7xl motion-reduce:shrink motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:gap-x-8 motion-reduce:gap-y-4 motion-reduce:px-4 sm:motion-reduce:px-6 lg:motion-reduce:px-8",
      )}
    >
      {items.map((item, i) => (
        <li key={i} className="shrink-0">
          {item}
        </li>
      ))}
    </ul>
  );
  return (
    <div className={cx("marquee-mask overflow-hidden motion-reduce:[mask-image:none]", className)}>
      <div
        className="marquee-track flex w-max motion-reduce:w-full"
        style={{ "--marquee-duration": `${duration}s` } as CSSProperties}
      >
        {copy(false)}
        {copy(true)}
      </div>
    </div>
  );
}
