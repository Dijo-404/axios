import type { ReactNode } from "react";
import { Panel } from "@/components/ui/Panel";
import { RevealText } from "@/components/ui/RevealText";
import { SectionLabel } from "@/components/ui/SectionLabel";

const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const WAYS: { name: string; body: string; icon: ReactNode }[] = [
  {
    name: "Wallet",
    body: "Phantom, Solflare or any Wallet Standard wallet signs the purchase on the site.",
    icon: (
      <>
        <rect x="4" y="8" width="24" height="17" rx="4" {...s} />
        <path d="M8 8V7a3 3 0 0 1 3-3h11" {...s} />
        <path d="M21 16.5h7" {...s} />
        <circle cx="22.5" cy="16.5" r="0.6" fill="currentColor" />
      </>
    ),
  },
  {
    name: "Solana Pay QR",
    body: "Scan the code on the shop page with a phone wallet. It requests the same purchase.",
    icon: (
      <>
        <rect x="4" y="4" width="9" height="9" rx="1.5" {...s} />
        <rect x="19" y="4" width="9" height="9" rx="1.5" {...s} />
        <rect x="4" y="19" width="9" height="9" rx="1.5" {...s} />
        <path d="M19 19h3v3h-3zM25 19h3M19 25v3M22 28h6v-6" {...s} />
      </>
    ),
  },
  {
    name: "Pollar",
    body: "Sign in through Pollar with your own Solana wallet, then approve the same purchase.",
    icon: (
      <>
        <circle cx="16" cy="11" r="5" {...s} />
        <path d="M6 27c1.5-5 5.5-8 10-8s8.5 3 10 8" {...s} />
      </>
    ),
  },
  {
    name: "Blink",
    body: "Every receipt has a claim link that works as a Solana Action, so a claim can start wherever it is shared.",
    icon: (
      <>
        <path d="M14 18a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-1.5 1.5" {...s} />
        <path d="M18 14a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l1.5-1.5" {...s} />
      </>
    ),
  },
];

/** 04 Pay any way: one peach card, three routes into the same `buy`, then the Blink that claims. */
export function PayAnyWay() {
  return (
    <section aria-labelledby="pay-title" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-12">
        <div>
          <SectionLabel index="04">Pay any way</SectionLabel>
          <RevealText id="pay-title" className="mt-6 max-w-3xl text-[clamp(2.25rem,4.6vw,3.75rem)] leading-[1.02] tracking-[-0.04em]">
            Three ways to pay, one way to claim.
          </RevealText>
        </div>
        <p className="max-w-sm text-[15px] leading-relaxed text-body">
          Every checkout builds the same purchase instruction, so each one reserves the rebate on-chain.
        </p>
      </div>
      <Panel as="div" tone="peach" className="mt-12">
        <ul className="grid gap-y-8 sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-4 lg:gap-x-0">
          {WAYS.map((w) => (
            <li key={w.name} className="lg:border-l lg:border-hairline-strong lg:px-8 lg:first:border-l-0 lg:first:pl-0 lg:last:pr-0">
              <svg viewBox="0 0 32 32" aria-hidden className="size-9 text-fg">
                {w.icon}
              </svg>
              <h3 className="mt-6 font-display text-2xl leading-tight tracking-[-0.03em] text-fg">{w.name}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-body">{w.body}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  );
}
