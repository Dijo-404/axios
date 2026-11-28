"use client";

import { useEffect, type ReactNode } from "react";

// shortcut: a module flag skips the enter animation on the first page load (so it never delays that page's LCP);
// it stays set for the tab's lifetime, which is exactly "every later client navigation".
let hydrated = false;

/**
 * (app) route transition: each client navigation between app pages fades the new page in with an 8px rise (250 ms,
 * CSS `page-enter`, off under reduced motion). The first load renders plainly, so server and client HTML match.
 */
export default function AppTemplate({ children }: { children: ReactNode }) {
  useEffect(() => {
    hydrated = true;
  }, []);
  return <div className={hydrated ? "page-enter flex flex-1 flex-col" : "flex flex-1 flex-col"}>{children}</div>;
}
