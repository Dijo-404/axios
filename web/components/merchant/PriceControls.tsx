"use client";

import { useState } from "react";
import type { Program } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { Axios } from "@/lib/idl/axios";
import { Sparkline } from "@/components/charts/Sparkline";
import { Stat } from "@/components/ui/Stat";
import { formatTusdc } from "@/lib/format";
import { buildSetPrice } from "@/lib/tx";
import { useRun } from "./hooks";
import { positiveAmount } from "./logic";
import { BTN, BTN_PRIMARY, Card, INPUT } from "./ui";

// Demo 0:35: cut to 16, then straight back to 20.
const PRESETS = [BigInt(16_000_000), BigInt(20_000_000)];

/** Every send creates a permanent PricePoint: test on localnet, not on the devnet demo product. */
export function PriceControls({
  program,
  product,
  price,
  trend,
  signer,
}: {
  program: Program<Axios>;
  product: PublicKey;
  price: bigint | null;
  /** Price points (unix s, tUSDC), oldest first, for the sparkline. Hidden below 2 points. */
  trend?: { x: number; y: number }[];
  signer: PublicKey | null;
}) {
  const { busy, run } = useRun();
  const [text, setText] = useState("");
  const typed = positiveAmount(text);
  // set_price of 0 or of the current price fails with InvalidPrice (D3).
  const canSet = (v: bigint | null): v is bigint => !!signer && !busy && price !== null && v !== null && v !== price;
  const send = (newPrice: bigint) => run(() => buildSetPrice({ program, authority: signer!, product, newPrice }));

  return (
    <Card title="Price" ticks>
      <Stat label="Current price" value={price} unit="tUSDC" size="lg" ticker />
      {trend && trend.length > 1 && (
        <div className="mt-4 flex items-center gap-3">
          <Sparkline data={trend} step className="h-10 min-w-0 flex-1" />
          <span className="label-mono shrink-0 text-[11px] text-muted">{trend.length} points</span>
        </div>
      )}
      <div className="mt-auto grid grid-cols-2 gap-2 pt-6">
        {PRESETS.map((v) => (
          <button
            key={v.toString()}
            type="button"
            className={`${BTN} num`}
            aria-label={`Set price to ${formatTusdc(v)}`}
            disabled={!canSet(v)}
            onClick={() => void send(v)}
          >
            {formatTusdc(v)}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSet(typed)) void send(typed);
        }}
      >
        <input
          className={INPUT}
          inputMode="decimal"
          placeholder="18.50"
          aria-label="New price (tUSDC)"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={BTN_PRIMARY} disabled={!canSet(typed)}>
          Set price
        </button>
      </form>
    </Card>
  );
}
