"use client";

import { useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, type MotionValue } from "motion/react";
import { Burst } from "@/components/ui/Burst";
import { DrawPath } from "@/components/ui/DrawPath";
import { RevealText } from "@/components/ui/RevealText";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Stat } from "@/components/ui/Stat";
import { StatusChip, type ChipStatus } from "@/components/ui/StatusChip";
import { cx, EASE } from "@/components/ui/styles";

type Step = {
  title: string;
  body: string;
  /** The big number for this step, its label and the receipt state after it. */
  value: number;
  label: string;
  status: ChipStatus;
  chip: string;
  price: string;
  reserved: string;
  back: string;
};

// The demo product: 20.00 tUSDC, 20% cap (4.00), price cut to 16.00. Step 4 is the other ending (no drop).
const STEPS: Step[] = [
  {
    title: "Buy at 20.00",
    body: "At checkout the program moves 4.00 tUSDC of the merchant's money into a reserve for your receipt. That is the product's cap: 20% of the price.",
    value: 4,
    label: "Reserved for you on-chain",
    status: "open",
    chip: "Protected",
    price: "20.00",
    reserved: "4.00",
    back: "0.00",
  },
  {
    title: "The price drops to 16.00",
    body: "The new price is written on-chain as a permanent price point. Putting the price back up later does not erase it.",
    value: 16,
    label: "Lowest price on record",
    status: "claimable",
    chip: "Claimable",
    price: "16.00",
    reserved: "4.00",
    back: "0.00",
  },
  {
    title: "Claim the difference",
    body: "You claim, or Claim Keeper claims for you. The program pays the drop, up to the cap, from the reserve. A second claim fails.",
    value: 4,
    label: "Paid back to your wallet",
    status: "settled",
    chip: "Claimed",
    price: "16.00",
    reserved: "0.00",
    back: "4.00",
  },
  {
    title: "No drop? The reserve goes back",
    body: "If the price holds until the window closes, the receipt expires and the unclaimed 4.00 returns to the merchant.",
    value: 4,
    label: "Returned to the merchant",
    status: "expired",
    chip: "Expired",
    price: "20.00",
    reserved: "0.00",
    back: "0.00",
  },
];

/**
 * 02 How it works. lg+ with motion: a 400svh track with a sticky frame; scroll picks the step and the receipt
 * on the right updates. Phones and reduced motion: the same steps stacked. Switched in CSS, so SSR matches.
 */
export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-4">
      <div className="mx-auto w-full max-w-7xl px-4 pt-16 sm:px-6 md:pt-24 lg:px-8">
        <SectionLabel index="02">How it works</SectionLabel>
        <RevealText id="how-title" className="mt-6 max-w-3xl text-[clamp(2.25rem,4.6vw,3.75rem)] leading-[1.02] tracking-[-0.04em]">
          Four steps. Every one is a Solana transaction.
        </RevealText>
      </div>
      <Sticky />
      <Stacked />
    </section>
  );
}

function Sticky() {
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const [step, setStep] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => setStep(Math.min(STEPS.length - 1, Math.floor(v * STEPS.length))));
  const s = STEPS[step];

  return (
    <div ref={track} className="hidden h-[400svh] lg:motion-safe:block">
      <div className="sticky top-0 flex h-svh items-center">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center gap-16 px-8">
          <ol className="relative space-y-8 pl-8">
            {/* Progress rail: hairline track; the ink line draws down through the four steps as the track scrolls. */}
            <span aria-hidden className="absolute inset-y-1 left-0 w-px bg-hairline-strong" />
            <Rail progress={scrollYProgress} className="absolute left-[0.5px] top-1 h-[calc(100%-0.5rem)]" />
            {STEPS.map((st, i) => (
              <li key={st.title} aria-current={i === step ? "step" : undefined} className="relative">
                <span
                  aria-hidden
                  className={cx(
                    "absolute -left-[37px] top-2 size-[11px] rounded-full border transition-colors duration-300",
                    i === step ? "border-coral bg-coral" : i < step ? "border-fg bg-fg" : "border-hairline-strong bg-cream",
                  )}
                />
                <p className="num text-xs text-muted">0{i + 1}</p>
                <h3
                  className={cx(
                    "mt-1 font-display text-[28px] leading-tight tracking-[-0.03em] transition-colors duration-300",
                    i === step ? "text-fg" : "text-muted",
                  )}
                >
                  {st.title}
                </h3>
                {/* Only the active step shows its text; grid rows 0fr -> 1fr animates the height without JS. */}
                <div
                  className={cx(
                    "grid transition-[grid-template-rows,opacity] duration-500 ease-out-expo",
                    i === step ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                  )}
                >
                  <p className="max-w-md overflow-hidden pt-2 text-[15px] leading-relaxed text-body">{st.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <ReceiptCard step={step} s={s} />
        </div>
      </div>
    </div>
  );
}

/** The demo receipt after the current step: big number, price line, ledger rows, status chip. */
function ReceiptCard({ step, s }: { step: number; s: Step }) {
  const dropped = step === 1 || step === 2;
  return (
    <div aria-hidden className="card corner-ticks rounded-media p-8">
      <div className="flex items-center justify-between gap-4">
        <p className="label-mono text-muted">Receipt · CAMKIT-01</p>
        <StatusChip status={s.status}>{s.chip}</StatusChip>
      </div>
      {/* Step 3 (claimed): a one-shot burst from the number, each time the scroll reaches it. */}
      <div className="relative mt-8 w-fit">
        <Stat label={s.label} value={s.value} unit="tUSDC" size="xl" ticker />
        <Burst trigger={step === 2 ? "claimed" : null} />
      </div>
      {/* Price line: 20.00, then a step down to 16.00 when the price drops. Same path shape, so motion morphs it. */}
      <svg viewBox="0 0 480 90" className="mt-8 w-full overflow-visible" fill="none">
        <path d="M0 20H480M0 70H480" stroke="var(--color-hairline)" strokeDasharray="3 5" />
        <motion.path
          initial={false}
          animate={{ d: dropped ? "M0 20 L220 20 L220 70 L480 70" : "M0 20 L220 20 L220 20 L480 20" }}
          transition={{ duration: 0.6, ease: EASE }}
          stroke="var(--color-fg)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <motion.circle
          initial={false}
          animate={{ cy: dropped ? 70 : 20 }}
          transition={{ duration: 0.6, ease: EASE }}
          cx="480"
          r="6"
          fill="var(--color-coral)"
        />
        <text x="0" y="12" className="num" fontSize="11" fill="var(--color-muted)">
          20.00
        </text>
        <text x="0" y="88" className="num" fontSize="11" fill="var(--color-muted)">
          16.00
        </text>
      </svg>
      <dl className="mt-6 grid grid-cols-4 gap-4 border-t border-hairline pt-5 text-sm">
        <Row term="Paid" value="20.00" />
        <Row term="Price now" value={s.price} />
        <Row term="Reserved" value={s.reserved} />
        <Row term="Paid back" value={s.back} />
      </dl>
    </div>
  );
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{term}</dt>
      <dd className="num mt-1 text-lg text-fg">
        <motion.span
          key={value}
          className="inline-block"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE }}
        >
          {value}
        </motion.span>
      </dd>
    </div>
  );
}

/**
 * A vertical ink line, 2px wide, that draws top to bottom. Its viewBox is stretched only vertically, so the stroke
 * keeps its width at any height. `progress` drives it; without one it draws with its own pass through the viewport.
 */
function Rail({ progress, className }: { progress?: MotionValue<number>; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 2 100" preserveAspectRatio="none" className={cx("w-[2px] -translate-x-1/2 overflow-visible", className)}>
      <DrawPath d="M1 0V100" mode="scroll" progress={progress} stroke="var(--color-fg)" strokeWidth={1.25} />
    </svg>
  );
}

/** Phones, tablets and reduced motion: the four steps as a timeline; the line draws from step to step on scroll. */
function Stacked() {
  return (
    <ol className="mx-auto mt-12 w-full max-w-7xl px-4 pb-16 sm:px-6 md:pb-24 lg:px-8 lg:motion-safe:hidden">
      {STEPS.map((st, i) => (
        <li key={st.title} className="relative pb-12 pl-9 last:pb-0 md:pl-12">
          {/* Node on the line, then the segment down to the next step. */}
          <span aria-hidden className="absolute left-0 top-1 size-[11px] rounded-full border border-fg bg-cream" />
          {i < STEPS.length - 1 && (
            <>
              <span aria-hidden className="absolute bottom-0 left-[5px] top-5 w-px bg-hairline-strong" />
              <Rail className="absolute left-[5.5px] top-5 h-[calc(100%-1.25rem)]" />
            </>
          )}
          <div className="grid gap-x-12 gap-y-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="num text-xs text-muted">0{i + 1}</p>
                <StatusChip status={st.status}>{st.chip}</StatusChip>
              </div>
              <h3 className="mt-3 font-display text-2xl leading-tight tracking-[-0.03em] text-fg md:text-[28px]">{st.title}</h3>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-body">{st.body}</p>
            </div>
            <div className="md:text-right">
              <p className="num text-5xl leading-none tracking-[-0.04em] text-fg">
                {st.value.toFixed(2)}
                <span className="ml-2 text-sm tracking-normal text-muted">tUSDC</span>
              </p>
              <p className="mt-1.5 text-sm text-muted">{st.label}</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
