"use client";

import { motion, useReducedMotion, type Transition } from "motion/react";
import { Button } from "@/components/ui/Button";
import { Magnetic } from "@/components/ui/Magnetic";
import { RevealText } from "@/components/ui/RevealText";
import { EASE } from "@/components/ui/styles";

/** Closing CTA band (surface-soft): one big line, the two ways in, and the price-drop rule drawn under them. */
export function CtaBand() {
  return (
    <section aria-labelledby="cta-title" className="border-t border-hairline bg-surface-soft">
      <div className="mx-auto w-full max-w-7xl px-4 pb-16 pt-20 sm:px-6 md:pb-20 md:pt-28 lg:px-8">
        <div className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <RevealText id="cta-title" className="max-w-4xl text-[clamp(2.75rem,7vw,6rem)] leading-[0.96] tracking-[-0.05em]">
              Buy it once. Never overpay for it.
            </RevealText>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-body">
              The demo store runs on Solana devnet with test tUSDC. Connect a wallet and try the whole loop in a minute.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Magnetic>
              <Button href="/connect" variant="arrow" size="lg">
                Launch app
              </Button>
            </Magnetic>
            <Magnetic>
              <Button href="/shop" variant="secondary" size="lg">
                Open the shop
              </Button>
            </Magnetic>
          </div>
        </div>
        <PriceRule />
      </div>
    </section>
  );
}

/**
 * The guarantee as one rule across the page: flat at 20.00, a drop to 16.00, a coral dot and "4.00 tUSDC back".
 * The ink line draws itself in 0.8 s when it scrolls into view (transform only); the labels are always in the HTML.
 */
function PriceRule() {
  const reduce = useReducedMotion();
  const at = (delay: number, duration: number): Transition => (reduce ? { duration: 0 } : { delay, duration, ease: EASE });
  const x = { hidden: { scaleX: 0 }, shown: { scaleX: 1 } };
  const y = { hidden: { scaleY: 0 }, shown: { scaleY: 1 } };
  return (
    <motion.div
      aria-hidden
      className="relative mt-16 h-28 font-mono text-xs text-muted [--drop:46%] md:mt-20 md:[--drop:62%]"
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, margin: "0px 0px -15% 0px" }}
    >
      <span className="absolute left-0 top-0 leading-4">Paid 20.00</span>
      <motion.span variants={x} transition={at(0, 0.35)} className="absolute left-0 top-6 h-0.5 w-(--drop) origin-left bg-fg" />
      <motion.span variants={y} transition={at(0.3, 0.14)} className="absolute bottom-6 left-(--drop) top-6 -ml-px w-0.5 origin-top bg-fg" />
      <motion.span variants={x} transition={at(0.42, 0.28)} className="absolute bottom-6 left-(--drop) right-0 h-0.5 origin-left bg-fg" />
      <motion.span
        variants={{ hidden: { scale: 0 }, shown: { scale: 1 } }}
        transition={at(0.6, 0.2)}
        className="absolute bottom-6 right-0 size-3.5 translate-x-1/2 translate-y-[calc(50%-1px)] rounded-full bg-coral"
      />
      <span className="absolute left-[calc(var(--drop)+0.75rem)] top-[5.75rem] leading-4">Price drops to 16.00</span>
      <span className="absolute bottom-10 right-0 rounded-full bg-mint px-3 py-1.5 leading-none text-ink">4.00 tUSDC back</span>
    </motion.div>
  );
}
