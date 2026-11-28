import type { ReactNode } from "react";
import { cx } from "./styles";

/**
 * Horizontal-scroll wrapper for a data table. Tables are styled globally (globals.css): hairline under <thead>,
 * quiet row hover, tabular figures. Mark number cells with `className="num"` for mono, right-aligned figures.
 */
export function DataTable({ children, caption, className }: { children: ReactNode; caption?: string; className?: string }) {
  return (
    // Focusable named region: on a phone the table scrolls sideways, and keyboard users need to reach that scroll.
    <div className={cx("overflow-x-auto", className)} tabIndex={0} role="region" aria-label={caption}>
      <table>
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}
