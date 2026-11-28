import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { SectionLabel } from "./SectionLabel";
import { cx } from "./styles";

/** Signature fill. coral = coral-oxide. Dark tones (coral, forest, teal, navy) get white text; the rest ink. */
export type Tone = "coral" | "forest" | "teal" | "lavender" | "peach" | "ochre" | "mint" | "navy" | "cream" | "white";

// Static strings so Tailwind sees every class. Each tone-* utility also redefines fg/muted/hairline/cta for its subtree.
const TONE: Record<Tone, string> = {
  coral: "tone-coral",
  forest: "tone-forest",
  teal: "tone-teal",
  navy: "tone-navy",
  lavender: "tone-lavender",
  peach: "tone-peach",
  ochre: "tone-ochre",
  mint: "tone-mint",
  // On cream, the two light fills keep a hairline so they still read as a card.
  cream: "tone-cream border border-hairline",
  white: "tone-white border border-hairline",
};

type PanelProps = Omit<ComponentPropsWithoutRef<"section">, "title"> & {
  /** Element to render: `section` (default) or a plain `div`/`article`/`aside`. */
  as?: "section" | "div" | "article" | "aside";
  /** Signature card: full colour fill, 24px radius, 32-40px padding, text colours set for AA. Omit for a white data card. */
  tone?: Tone;
  /** Blueprint ticks just outside the four corners. */
  ticks?: boolean;
  /** Step number for a SectionLabel at the top, e.g. "01". Use only when panels form a sequence. */
  index?: string;
  /** SectionLabel text next to `index`. */
  label?: ReactNode;
  /** Heading, rendered as <h2>. */
  title?: ReactNode;
};

/**
 * Card. Default: white, warm hairline, 16px radius. With `tone`: a signature card.
 * Do not pass padding, radius or background in className (cx does not merge conflicts): pick a `tone` or wrap.
 */
export function Panel({ as: Tag = "section", tone, ticks, index, label, title, className, children, ...rest }: PanelProps) {
  return (
    <Tag
      {...rest}
      className={cx(
        "relative",
        tone ? cx(TONE[tone], "rounded-feature p-8 sm:p-10") : "card rounded-card p-5 sm:p-6",
        ticks && "corner-ticks",
        className,
      )}
    >
      {index && (
        <SectionLabel index={index} className="mb-4">
          {label}
        </SectionLabel>
      )}
      {title && <h2 className="mb-4 font-display text-2xl font-medium tracking-[-0.03em] text-fg">{title}</h2>}
      {children}
    </Tag>
  );
}
