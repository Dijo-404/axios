import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { SectionLabel } from "./SectionLabel";
import { cx } from "./styles";

type PanelProps = Omit<ComponentPropsWithoutRef<"section">, "title"> & {
  /** Element to render: `section` (default) or a plain `div`/`article`/`aside`. */
  as?: "section" | "div" | "article" | "aside";
  /** Blueprint ticks just outside the four corners. */
  ticks?: boolean;
  /** Step number for a SectionLabel at the top, e.g. "01". Use only when panels form a sequence. */
  index?: string;
  /** SectionLabel text next to `index`. */
  label?: ReactNode;
  /** Heading, rendered as <h2>. */
  title?: ReactNode;
};

/** Glass panel: hairline frame, 20px radius, optional corner ticks, numbered label and heading. */
export function Panel({ as: Tag = "section", ticks, index, label, title, className, children, ...rest }: PanelProps) {
  return (
    <Tag {...rest} className={cx("glass relative rounded-panel p-5 sm:p-6", ticks && "corner-ticks", className)}>
      {index && (
        <SectionLabel index={index} className="mb-4">
          {label}
        </SectionLabel>
      )}
      {title && <h2 className="mb-4 text-xl font-light tracking-tight text-fg">{title}</h2>}
      {children}
    </Tag>
  );
}
