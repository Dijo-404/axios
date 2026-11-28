import { Button } from "@/components/ui/Button";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { Tag } from "@/components/ui/Tag";

// Placeholder hero: the landing page agent replaces this page. No Reveal on the headline, so it is the LCP without JS.
export default function LandingPage() {
  return (
    <main className="flex flex-1 flex-col">
      {/* Lenis on the landing only: /connect and the app keep native scroll. */}
      <SmoothScroll />
      <section className="mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-6xl flex-col justify-center px-4 pb-20 pt-8">
        <div className="relative">
          <h1 className="origin-bottom-left -skew-x-6 font-display text-[clamp(3.75rem,13.5vw,11.5rem)] font-black uppercase leading-[0.84] tracking-[-0.01em] text-fg">
            <span className="block">Pay today.</span>
            <span className="block">Price drops?</span>
            <span className="block">Get it back.</span>
          </h1>
          {/* Phones: a wrapped row under the headline. md+: the pills overlap the headline. */}
          <div className="mt-6 flex flex-wrap gap-2 md:contents">
            <Tag tilt={-7} className="md:absolute md:right-[6%] md:top-[4%]">
              Rebate reserved on-chain
            </Tag>
            <Tag tilt={5} tone="ember" className="md:absolute md:left-[33%] md:top-[37%]">
              Solana devnet
            </Tag>
            <Tag tilt={-3} tone="glass" className="md:absolute md:bottom-[3%] md:right-[1%]">
              AI-watched prices
            </Tag>
          </div>
        </div>
        <p className="mt-10 max-w-xl text-lg text-muted">
          At checkout the program sets your rebate aside on-chain. If the price falls before the window closes, you claim
          the difference.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button href="/connect" variant="arrow" size="lg">
            Launch app
          </Button>
          <Button href="/shop" variant="outline" size="lg">
            Open shop
          </Button>
        </div>
      </section>
    </main>
  );
}
