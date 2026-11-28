import type { ReactNode } from "react";
import Link from "next/link";
import { DevnetBadge, Logo } from "@/components/shell/Brand";

const PAGES = [
  { href: "/shop", label: "Shop" },
  { href: "/receipts", label: "Receipts" },
  { href: "/merchant", label: "Merchant" },
  { href: "/agent", label: "Agent" },
] as const;

/** Site chrome (landing + connect): minimal header on cream, cream footer. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  // `brand` turns on the display headings. overflow-x-clip keeps tilted hero tags from adding a horizontal scroll;
  // no z-index here, so the grain stays underneath.
  return (
    <div className="brand relative flex flex-1 flex-col overflow-x-clip">
      <header className="mx-auto flex w-full max-w-7xl items-center gap-8 px-4 py-5 sm:px-6 lg:px-8">
        <Logo className="-ml-2" />
        <nav aria-label="Site" className="hidden text-[15px] text-body md:block">
          {PAGES.map(({ href, label }, i) => (
            <span key={href}>
              <Link href={href} className="underline-offset-4 hover:text-ink hover:underline">
                {label}
              </Link>
              {i < PAGES.length - 1 && ", "}
            </span>
          ))}
        </nav>
        <Link
          href="/connect"
          className="group ml-auto inline-flex items-center gap-1.5 border-b border-ink pb-0.5 text-[15px] font-medium text-ink"
        >
          Launch app
          <span
            aria-hidden
            className="text-coral-oxide transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          >
            ↗
          </span>
        </Link>
      </header>
      {children}
      <footer className="border-t border-hairline bg-surface-soft">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-8 gap-y-3 px-4 py-10 text-sm text-muted sm:px-6 lg:px-8">
          <Logo className="-ml-2" />
          <p>A price-drop guarantee enforced by a Solana program.</p>
          <DevnetBadge className="sm:ml-auto" />
        </div>
      </footer>
    </div>
  );
}
