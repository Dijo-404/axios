import { Panel } from "@/components/ui/Panel";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { FillText } from "./FillText";

const POINTS = [
  {
    title: "Today, a refund is a favour",
    body: "Price-match policies depend on you noticing the cut and on the store agreeing to pay.",
  },
  {
    title: "With Axios, the money is already set aside",
    body: "At checkout the program reserves a capped rebate from the merchant's vault. The store can't take it back.",
  },
  {
    title: "The store's own price is the oracle",
    body: "Cutting the checkout price creates the rebate. Restoring the price later doesn't cancel it.",
  },
] as const;

/** 01 The problem: the coral signature card. */
export function Problem() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      <Panel tone="coral" aria-labelledby="problem-title" className="md:p-14 lg:p-16">
        <SectionLabel index="01">The problem</SectionLabel>
        <h2 id="problem-title" className="sr-only">
          The problem
        </h2>
        <FillText
          className="mt-8 max-w-5xl font-display text-[clamp(1.875rem,4.4vw,3.75rem)] font-medium leading-[1.06] tracking-[-0.035em] text-fg"
          text="You pay 20.00 on Monday. On Friday the same item sells for 16.00, and the store keeps the difference."
        />
        <ul className="mt-12 grid gap-8 border-t border-hairline pt-8 md:mt-16 md:grid-cols-3 md:gap-10">
          {POINTS.map((p) => (
            <li key={p.title}>
              <h3 className="text-lg font-medium leading-snug text-fg">{p.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-body">{p.body}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
