import { Marquee } from "@/components/ui/Marquee";

const STACK = ["Solana", "Anchor", "Claude Haiku", "Firecrawl", "Supabase", "Pollar", "ElevenLabs", "Solana Pay", "Blinks"] as const;

/** The stack, as a slow strip above the footer (pauses on hover; one static row under reduced motion). */
export function StackMarquee() {
  return (
    <section aria-labelledby="stack-title" className="bg-surface-soft pb-14 md:pb-20">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <p id="stack-title" className="border-t border-hairline-strong pt-5 text-sm text-muted">
          Built with
        </p>
      </div>
      <Marquee label="Built with" duration={36} className="mt-6">
        {STACK.map((name) => (
          <span key={name} className="flex items-center gap-8 motion-safe:gap-10 md:motion-safe:gap-16">
            <span className="font-display text-[clamp(2rem,4vw,3.5rem)] font-medium leading-none tracking-[-0.04em] text-fg">
              {name}
            </span>
            {/* The static list (reduced motion) ends on a name, not a separator. */}
            <span aria-hidden className="size-2.5 rounded-full bg-coral motion-reduce:[li:last-child_&]:hidden" />
          </span>
        ))}
      </Marquee>
    </section>
  );
}
