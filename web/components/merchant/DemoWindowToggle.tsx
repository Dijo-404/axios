"use client";

import type { Program } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { Product } from "@/lib/accounts";
import type { Axios } from "@/lib/idl/axios";
import { buildSetTerms } from "@/lib/tx";
import { useRun } from "./hooks";
import { BTN, Card } from "./ui";

const DEMO_WINDOW = 60;
const NORMAL_WINDOW = 600;

export function isDemoWindow(product: Product | null): boolean {
  return product !== null && product.windowSecs.toNumber() === DEMO_WINDOW;
}

export function DemoWindowBanner() {
  return (
    <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      Window is 60 s: every new receipt expires fast. Buy now in the buyer tab, then turn this off.
    </div>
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
      <p className="text-sm text-muted">
        Claim window now: {account === null ? "…" : `${account.windowSecs.toString()} s`}
      </p>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className={`${BTN} mt-3`}
        disabled={!signer || !account || busy}
        onClick={() => void toggle()}
      >
        {on ? "Turn off (600 s)" : "Turn on (60 s)"}
      </button>
    </Card>
  );
}
