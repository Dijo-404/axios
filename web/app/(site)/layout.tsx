import type { ReactNode } from "react";
import Link from "next/link";
import { DevnetBadge, Logo } from "@/components/shell/Brand";
import { SmoothScroll } from "@/components/ui/SmoothScroll";

const PAGES = [
  { href: "/shop", label: "Shop" },
  { href: "/receipts", label: "Receipts" },
  { href: "/merchant", label: "Merchant" },
  { href: "/agent", label: "Agent" },
] as const;

/** Landing chrome: minimal header, Lenis smooth scroll, ember field behind the hero, footer. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  // overflow-clip keeps the tall ember field from making short pages scroll; no z-index here, so -z-2 stays below the grain.
  return (
    <div className="relative flex flex-1 flex-col overflow-clip">
      <SmoothScroll />
      {/* Below the grain (z -1): near-black falling into the ember glow, faded out at the bottom. */}
      <div
        aria-hidden
        className="ember-field pointer-events-none absolute inset-x-0 top-0 -z-2 h-[115svh] [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"
      />
      <header className="mx-auto flex w-full max-w-6xl items-center gap-6 px-4 py-5">
        <Logo />
        <nav aria-label="Site" className="hidden text-sm text-muted md:block">
          {PAGES.map(({ href, label }, i) => (
            <span key={href}>
              <Link href={href} className="hover:text-fg">
                {label}
              </Link>
              {i < PAGES.length - 1 && ", "}
            </span>
          ))}
        </nav>
        <Link
          href="/connect"
          className="group ml-auto inline-flex items-center gap-1.5 border-b border-fg/40 pb-0.5 text-sm text-fg transition-colors hover:border-ember"
        >
          Launch app
          <span aria-hidden className="text-ember transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
            ↗
          </span>
        </Link>
      </header>
      {children}
      <footer className="border-t border-hairline">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-8 text-sm text-muted">
          <Logo />
          <p>A price-drop guarantee enforced by a Solana program.</p>
          <DevnetBadge className="sm:ml-auto" />
        </div>
      </footer>
    </div>
  );
}
