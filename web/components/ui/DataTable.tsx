import type { ReactNode } from "react";
import { cx } from "./styles";

/**
 * Horizontal-scroll wrapper for a data table. Tables are styled globally (globals.css): hairline under <thead>,
 * quiet row hover, tabular figures. Mark number cells with `className="num"` for mono, right-aligned figures.
 */
export function DataTable({ children, caption, className }: { children: ReactNode; caption?: string; className?: string }) {
  return (
    <div className={cx("overflow-x-auto", className)}>
      <table>
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}
