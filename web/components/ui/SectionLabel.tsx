import type { ReactNode } from "react";
import { cx } from "./styles";

/** Numbered label for a step in a sequence: boxed mono index, short leader line, then the text. */
export function SectionLabel({ index, children, className }: { index: string; children?: ReactNode; className?: string }) {
  return (
    <p className={cx("flex items-center gap-2.5 text-sm text-muted", className)}>
      <span className="hairline rounded-[4px] px-1.5 py-px font-mono text-[11px] leading-4 text-fg">{index}</span>
      <span aria-hidden className="h-px w-8 bg-hairline-strong" />
      {children}
    </p>
  );
}
