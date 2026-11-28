import type { ReactNode } from "react";
import { AppNav } from "./AppNav";
import { DevnetBadge, Logo } from "./Brand";
import { Toaster } from "./Toast";
import { WalletButton } from "./WalletButton";

/** App chrome: sticky glass pill nav (logo, links, devnet badge, wallet), the page, and the toasts. Native scroll. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="relative z-40 px-4 pt-3 md:sticky md:top-0 md:pt-4">
        <div className="glass mx-auto flex max-w-5xl items-center gap-2 rounded-full py-1.5 pl-2 pr-1.5">
          <Logo />
          <nav aria-label="App" className="mx-auto hidden md:block">
            <AppNav />
          </nav>
          <DevnetBadge className="ml-auto md:ml-0" />
          <WalletButton />
        </div>
        {/* Phones: the links get their own pill under the bar. */}
        <nav aria-label="App" className="glass mx-auto mt-2 flex w-fit max-w-full justify-center overflow-x-auto rounded-full p-1 md:hidden">
          <AppNav />
        </nav>
      </header>
      {children}
      <Toaster />
    </>
  );
}
