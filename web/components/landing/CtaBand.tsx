import { Button } from "@/components/ui/Button";

/** Closing CTA on cream (Clay-style): one big line and the two ways in. */
export function CtaBand() {
  return (
    <section aria-labelledby="cta-title" className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
      <div className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 id="cta-title" className="max-w-4xl text-[clamp(2.75rem,7vw,6rem)] leading-[0.96] tracking-[-0.05em]">
            Buy it once. Never overpay for it.
          </h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-body">
            The demo store runs on Solana devnet with test tUSDC. Connect a wallet and try the whole loop in a minute.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <Button href="/connect" variant="arrow" size="lg">
            Launch app
          </Button>
          <Button href="/shop" variant="secondary" size="lg">
            Open the shop
          </Button>
        </div>
      </div>
    </section>
  );
}
