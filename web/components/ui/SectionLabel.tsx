import type { ReactNode } from "react";
import { cx } from "./styles";

/** Numbered label for a step in a sequence: boxed mono index, short leader line, then a mono uppercase label. */
export function SectionLabel({ index, children, className }: { index: string; children?: ReactNode; className?: string }) {
  return (
    <p className={cx("label-mono flex items-center gap-3 text-muted", className)}>
      <span className="rounded-[5px] border border-hairline-strong px-1.5 py-px text-[11px] leading-4 tracking-[0.04em] text-fg">
        {index}
      </span>
      <span aria-hidden className="h-px w-10 bg-hairline-strong" />
      {children}
    </p>
  );
}
