import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { Stat } from "@/components/ui/Stat";
import { Tag } from "@/components/ui/Tag";

// Placeholder hero: the landing page agent replaces this page. No Reveal on the headline, so it is the LCP without JS.
export default function LandingPage() {
  return (
    <main className="flex flex-1 flex-col">
      {/* Lenis on the landing only: /connect and the app keep native scroll. */}
      <SmoothScroll />
      <section className="mx-auto grid w-full max-w-7xl gap-12 px-4 pb-24 pt-8 sm:px-6 md:pt-14 lg:grid-cols-[1fr_360px] lg:items-center lg:px-8 lg:pb-28">
        <div>
          {/* --h is the headline size; md+ tags sit at the line ends in units of it, so they track the type at any width. */}
          <div className="relative [--h:clamp(3.25rem,9.5vw,7.5rem)]">
            <h1 className="font-display text-(length:--h) font-medium leading-[0.94] tracking-[-0.05em] text-fg">
              <span className="block">Pay today.</span>
              <span className="block">Price drops?</span>
              <span className="block">Get it back.</span>
            </h1>
            {/* Phones: a wrapped row under the headline. md+: the pills overlap the line ends. */}
            <div className="mt-6 flex flex-wrap gap-2 md:contents">
              <Tag tilt={-6} className="md:absolute md:left-[calc(var(--h)*3.95)] md:top-[calc(var(--h)*0.08)]">
                Rebate reserved on-chain
              </Tag>
              <Tag tilt={5} tone="coral" className="md:absolute md:left-[calc(var(--h)*4.6)] md:top-[calc(var(--h)*1.12)]">
                Solana devnet
              </Tag>
              <Tag tilt={-3} tone="cream" className="md:absolute md:left-[calc(var(--h)*4.15)] md:top-[calc(var(--h)*2.08)]">
                AI-watched prices
              </Tag>
            </div>
          </div>
          <p className="mt-10 max-w-xl text-lg text-body sm:text-xl">
            At checkout the program sets your rebate aside on-chain. If the price falls before the window closes, you claim
            the difference.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href="/connect" variant="arrow" size="lg">
              Launch app
            </Button>
            <Button href="/shop" variant="secondary" size="lg">
              Open shop
            </Button>
          </div>
        </div>
        <Panel as="aside" tone="coral" aria-label="Example receipt">
          <p className="label-mono text-muted">Example receipt</p>
          <Stat label="Back to you after the price fell" value={4} unit="tUSDC" size="xl" className="mt-8" />
          <dl className="mt-10 grid grid-cols-2 gap-4 border-t border-hairline pt-5 text-sm">
            <div>
              <dt className="text-muted">Paid</dt>
              <dd className="num mt-1 text-base text-fg">20.00</dd>
            </div>
            <div>
              <dt className="text-muted">Price now</dt>
              <dd className="num mt-1 text-base text-fg">16.00</dd>
            </div>
          </dl>
        </Panel>
      </section>
    </main>
  );
}
