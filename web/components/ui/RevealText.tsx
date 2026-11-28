"use client";

import { Fragment, useRef, type CSSProperties } from "react";
import { useInView } from "motion/react";
import { cx } from "./styles";

type RevealTextProps = {
  /** The heading text. It is in the server HTML in full; only its words are animated. */
  children: string;
  /** Element to render. Default h2. Do not use it on the LCP headline. */
  as?: "h1" | "h2" | "h3" | "p";
  id?: string;
  className?: string;
  /** Seconds before the first word moves. */
  delay?: number;
};

/**
 * Heading whose words rise and fade in, staggered, the first time it scrolls into view.
 * CSS does the animation (globals.css `reveal-text`): words are hidden only when scripting is on and motion is allowed,
 * so the text shows without JavaScript and instantly under reduced motion.
 */
export function RevealText({ children, as: Tag = "h2", id, className, delay = 0 }: RevealTextProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  const shown = useInView(ref, { once: true, margin: "0px 0px -12% 0px" });
  return (
    <Tag
      ref={ref}
      id={id}
      className={cx("reveal-text", className)}
      data-shown={shown || undefined}
      style={delay ? ({ "--reveal-delay": `${delay * 1000}ms` } as CSSProperties) : undefined}
    >
      {children.split(" ").map((word, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="reveal-word" style={{ "--i": i } as CSSProperties}>
            {word}
          </span>
        </Fragment>
      ))}
    </Tag>
  );
}
