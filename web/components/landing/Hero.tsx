import { Button } from "@/components/ui/Button";
import { Magnetic } from "@/components/ui/Magnetic";
import { Tag } from "@/components/ui/Tag";
import { cx } from "@/components/ui/styles";
import { HeroObject } from "./HeroObject";

/** Hero: the headline is plain server HTML (the LCP); the 3D object loads beside it on the client. */
export function Hero() {
  return (
    <section className="relative mx-auto grid w-full max-w-7xl items-center gap-6 px-4 pb-12 pt-6 sm:px-6 md:pt-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-10 lg:px-8 lg:pb-20">
      <div className="relative z-10">
        {/* --h is the headline size; md+ tags sit at the line ends in units of it, so they track the type at any width. */}
        <div className="relative [--h:clamp(3.25rem,7.8vw,7rem)]">
          <h1 className="font-display text-(length:--h) font-medium leading-[0.94] tracking-[-0.05em] text-fg">
            <span className="block">Pay today.</span>
            <span className="block">Price drops?</span>
            <span className="block">Get it back.</span>
          </h1>
          {/* Phones: a wrapped row under the headline. md+: the pills overlap the line ends. They stamp on after first
              paint (CSS, so the headline, the LCP, is never held back). */}
          <div className="mt-6 flex flex-wrap gap-2 md:contents">
            <Tag tilt={-6} className="stamp-in [--stamp-delay:250ms] md:absolute md:left-[calc(var(--h)*3.95)] md:top-[calc(var(--h)*0.08)]">
              Rebate reserved on-chain
            </Tag>
            <Tag tilt={5} tone="coral" className="stamp-in [--stamp-delay:370ms] md:absolute md:left-[calc(var(--h)*4.6)] md:top-[calc(var(--h)*1.12)]">
              Solana devnet
            </Tag>
            <Tag tilt={-3} tone="cream" className="stamp-in [--stamp-delay:490ms] md:absolute md:left-[calc(var(--h)*4.15)] md:top-[calc(var(--h)*2.08)]">
              AI-watched prices
            </Tag>
          </div>
        </div>
        <p className="mt-8 max-w-xl text-lg leading-relaxed text-body sm:mt-10 sm:text-xl">
          At checkout a Solana program sets your rebate aside. If the store cuts the price before the window closes, you
          claim the difference.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Magnetic>
            <Button href="/connect" variant="arrow" size="lg">
              Launch app
            </Button>
          </Magnetic>
          <Magnetic>
            <Button href="#how" variant="secondary" size="lg">
              How it works
            </Button>
          </Magnetic>
        </div>
      </div>
      <HeroObject className="mx-auto aspect-[5/6] w-full max-w-[400px] lg:max-w-[520px]" />
      <ScrollBadge className="absolute bottom-4 right-8 hidden lg:flex" />
    </section>
  );
}

/** Rotating circular "Scroll" badge (laboiteaslides). A link to How it works; the ring stops under reduced motion. */
function ScrollBadge({ className }: { className?: string }) {
  return (
    <a
      href="#how"
      aria-label="Scroll to How it works"
      className={cx("group size-28 items-center justify-center rounded-full", className)}
    >
      <svg viewBox="0 0 112 112" aria-hidden className="absolute size-28 animate-[spin_18s_linear_infinite] motion-reduce:animate-none">
        <defs>
          <path id="badge-ring" d="M56 56m-41 0a41 41 0 1 1 82 0a41 41 0 1 1-82 0" />
        </defs>
        <text className="font-mono" fontSize="10.5" letterSpacing="4.3" fill="var(--color-fg)">
          <textPath href="#badge-ring">SCROLL • HOW IT WORKS • </textPath>
        </text>
      </svg>
      <span
        aria-hidden
        className="grid size-11 place-items-center rounded-full bg-coral text-ink transition-transform duration-300 ease-out-expo group-hover:translate-y-0.5"
      >
        <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M8 3v10M4 9l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </a>
  );
}
