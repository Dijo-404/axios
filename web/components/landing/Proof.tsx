import { SectionLabel } from "@/components/ui/SectionLabel";
import { Stat } from "@/components/ui/Stat";

const PROGRAM_ID = "9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT";
const EXPLORER = `https://explorer.solana.com/address/${PROGRAM_ID}?cluster=devnet`;
const README = "https://github.com/Dijo-404/axios#readme";
const STACK = ["Anchor", "Solana", "Next.js", "Claude", "Firecrawl", "Supabase", "Pollar"] as const;

/** 05 Proof: the navy band. Program id with an Explorer link, test counts, README, the stack. */
export function Proof() {
  return (
    <section aria-labelledby="proof-title" className="tone-navy py-16 md:py-24">
      <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16 lg:px-8">
        <div>
          <SectionLabel index="05">Proof</SectionLabel>
          <h2 id="proof-title" className="mt-6 text-[clamp(2.25rem,4.6vw,3.75rem)] leading-[1.02] tracking-[-0.04em]">
            Check every claim yourself, on devnet.
          </h2>
          <div className="mt-10 border-y border-hairline py-6">
            <p className="label-mono text-muted">Program id, Solana devnet</p>
            <p className="num mt-3 break-all text-lg text-fg sm:text-xl">{PROGRAM_ID}</p>
            <div className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-[15px] font-medium">
              <ExternalLink href={EXPLORER}>View on Solana Explorer</ExternalLink>
              <ExternalLink href={README}>Read the README on GitHub</ExternalLink>
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-end gap-10">
          <div className="grid grid-cols-2 gap-6">
            <Stat label="program tests passing" value={63} decimals={0} size="lg" />
            <Stat label="web tests passing" value={144} decimals={0} size="lg" />
          </div>
          <div>
            <p className="label-mono text-muted">Built with</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {STACK.map((t) => (
                <li key={t} className="rounded-full border border-hairline-strong px-3.5 py-1.5 text-sm text-fg">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function ExternalLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group inline-flex items-center gap-1.5 border-b border-fg pb-0.5 text-fg"
    >
      {children}
      <span aria-hidden className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
        ↗
      </span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
