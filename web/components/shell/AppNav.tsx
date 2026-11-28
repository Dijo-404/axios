"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/styles";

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
  return (
    <ul className="flex items-center gap-0.5">
      {LINKS.map(({ href, label }) => {
        const active = isActive(href, path);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "block rounded-full px-3.5 py-1.5 text-sm transition-colors duration-200",
                active ? "bg-fg/10 text-fg" : "text-muted hover:text-fg",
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

/** Shop · Receipts · Merchant · Agent with the current page marked (aria-current). */
export function AppNav() {
  // usePathname suspends on /claim/[receipt] under cacheComponents: the fallback is the same list, unmarked.
  return (
    <Suspense fallback={<Links path={null} />}>
      <ActiveLinks />
    </Suspense>
  );
}
