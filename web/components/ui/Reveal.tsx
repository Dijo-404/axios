"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { EASE } from "./styles";

type Tag = "div" | "section" | "header" | "article" | "ul" | "ol" | "li" | "p" | "span";
type Props = { as?: Tag; className?: string; children: ReactNode };

const HIDDEN = { opacity: 0, y: 24 };
const SHOWN = { opacity: 1, y: 0 };
const VIEWPORT = { once: true, margin: "0px 0px -10% 0px" };
// A static map, not motion[as] per render: components created during render would remount every time.
const TAGS: Record<Tag, typeof motion.div> = {
  div: motion.div,
  section: motion.section,
  header: motion.header,
  article: motion.article,
  ul: motion.ul as typeof motion.div,
  ol: motion.ol as typeof motion.div,
  li: motion.li as typeof motion.div,
  p: motion.p as typeof motion.div,
  span: motion.span as typeof motion.div,
};

// Reduced motion only changes the transition, never the markup, so server and client render the same HTML.

/** Fades and slides its content up once, when it scrolls into view. Instant under reduced motion. */
export function Reveal({ as = "div", delay = 0, className, children }: Props & { delay?: number }) {
  const reduce = useReducedMotion();
  const M = TAGS[as];
  return (
    <M
      className={className}
      initial={HIDDEN}
      whileInView={SHOWN}
      viewport={VIEWPORT}
      transition={reduce ? { duration: 0 } : { duration: 0.7, ease: EASE, delay }}
    >
      {children}
    </M>
  );
}

/** Staggers its RevealItem children (0.06 s apart by default) when the group scrolls into view. */
export function RevealGroup({ as = "div", stagger = 0.06, className, children }: Props & { stagger?: number }) {
  const reduce = useReducedMotion();
  const M = TAGS[as];
  return (
    <M
      className={className}
      initial="hidden"
      whileInView="shown"
      viewport={VIEWPORT}
      variants={{ hidden: {}, shown: { transition: { staggerChildren: reduce ? 0 : stagger } } }}
    >
      {children}
    </M>
  );
}

/** One staggered child of a RevealGroup. */
export function RevealItem({ as = "div", className, children }: Props) {
  const reduce = useReducedMotion();
  const M = TAGS[as];
  return (
    <M
      className={className}
      variants={{
        hidden: HIDDEN,
        shown: { ...SHOWN, transition: reduce ? { duration: 0 } : { duration: 0.7, ease: EASE } },
      }}
    >
      {children}
    </M>
  );
}
