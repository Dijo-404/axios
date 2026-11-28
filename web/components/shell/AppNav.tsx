"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { cx, EASE } from "@/components/ui/styles";

const LINKS = [
  { href: "/shop", label: "Shop" },
  { href: "/receipts", label: "Receipts" },
  { href: "/merchant", label: "Merchant" },
  { href: "/agent", label: "Agent" },
] as const;

function isActive(href: string, path: string | null): boolean {
  if (!path) return false;
  // A claim page belongs to the buyer's receipts.
  return path === href || path.startsWith(`${href}/`) || (href === "/receipts" && path.startsWith("/claim/"));
}

function Links({ path }: { path: string | null }) {
  const reduce = useReducedMotion();
  return (
    <ul className="flex items-center gap-0.5">
      {LINKS.map(({ href, label }) => {
        const active = isActive(href, path);
        return (
          <li key={href} className="relative">
            {/* The ink pill slides from the old link to the new one (shared layoutId); instant under reduced motion. */}
            {active && (
              <motion.span
                aria-hidden
                layoutId="nav-pill"
                className="absolute inset-0 rounded-full bg-ink"
                transition={reduce ? { duration: 0 } : { duration: 0.4, ease: EASE }}
              />
            )}
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "relative block rounded-full px-4 py-2 text-sm font-medium leading-none transition-colors duration-200",
                active ? "text-white" : "text-body hover:bg-ink/6 hover:text-ink",
              )}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActiveLinks() {
  return <Links path={usePathname()} />;
}

/**
 * Shop · Receipts · Merchant · Agent with the current page marked (aria-current). `id` scopes the sliding pill, so the
 * desktop and phone navs (both mounted, one hidden by CSS) never trade pills.
 */
export function AppNav({ id }: { id: string }) {
  // usePathname suspends on /claim/[receipt] under cacheComponents: the fallback is the same list, unmarked.
  return (
    <LayoutGroup id={id}>
      <Suspense fallback={<Links path={null} />}>
        <ActiveLinks />
      </Suspense>
    </LayoutGroup>
  );
}
