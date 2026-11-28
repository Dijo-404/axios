"use client";

import type { Program } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { Product } from "@/lib/accounts";
import type { Axios } from "@/lib/idl/axios";
import { Stat } from "@/components/ui/Stat";
import { cx } from "@/components/ui/styles";
import { buildSetTerms } from "@/lib/tx";
import { useRun } from "./hooks";
import { Card, Note } from "./ui";

const DEMO_WINDOW = 60;
const NORMAL_WINDOW = 600;

export function isDemoWindow(product: Product | null): boolean {
  return product !== null && product.windowSecs.toNumber() === DEMO_WINDOW;
}

export function DemoWindowBanner() {
  return (
    <Note
      role="status"
      tint="ochre"
      icon={
        <>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M8 5v3l2 1.5" />
        </>
      }
    >
      Window is 60 s: every new receipt expires fast. Buy now in the buyer tab, then turn this off.
    </Note>
  );
}

/**
 * D9 without the buy: on sends set_terms(cap, 60, active), off sends set_terms(cap, 600, active).
 * The buyer buys in between from the buyer tab. State is the live product.window_secs, not local state.
 */
export function DemoWindowToggle({
  program,
  product,
  account,
  signer,
}: {
  program: Program<Axios>;
  product: PublicKey;
  account: Product | null;
  signer: PublicKey | null;
}) {
  const { busy, run } = useRun();
  const on = isDemoWindow(account);
  const toggle = () =>
    run(() =>
      buildSetTerms({
        program,
        authority: signer!,
        product,
        // set_terms sets all three: keep the current cap and active, or the toggle changes them too.
        capBps: account!.capBps,
        windowSecs: on ? NORMAL_WINDOW : DEMO_WINDOW,
        active: account!.active,
      }),
    );

  return (
    <Card title="60 s demo receipt">
      <Stat
        label="Claim window now"
        value={account === null ? null : account.windowSecs.toNumber()}
        decimals={0}
        unit="s"
        size="lg"
      />
      <p className="mt-3 text-sm text-muted">On: receipts bought now expire after 60 s instead of 600 s.</p>
      <div className="mt-auto pt-6">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-full border border-hairline-strong bg-surface py-1.5 pl-5 pr-1.5 text-sm font-medium text-fg transition-colors not-disabled:hover:border-fg/40 disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!signer || !account || busy}
          onClick={() => void toggle()}
        >
          {on ? "Turn off (600 s)" : "Turn on (60 s)"}
          {/* Track + knob: ink track and coral knob when on; outlined when off (>= 3:1 either way). */}
          <span
            aria-hidden
            className={cx(
              "relative h-8 w-14 shrink-0 rounded-full border-[1.5px] transition-colors duration-200",
              on ? "border-ink bg-ink" : "border-ink/55 bg-card",
            )}
          >
            <span
              className={cx(
                "absolute top-1/2 left-1 size-5 -translate-y-1/2 rounded-full transition-transform duration-200 ease-out-expo motion-reduce:transition-none",
                on ? "translate-x-6 bg-coral" : "bg-ink/55",
              )}
            />
          </span>
        </button>
      </div>
    </Card>
  );
}
