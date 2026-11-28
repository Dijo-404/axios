"use client";

import { useState } from "react";
import type { Program } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { Axios } from "@/lib/idl/axios";
import { formatTusdc } from "@/lib/format";
import { buildSetPrice } from "@/lib/tx";
import { useRun } from "./hooks";
import { positiveAmount } from "./logic";
import { BTN, Card, INPUT } from "./ui";

// Demo 0:35: cut to 16, then straight back to 20.
const PRESETS = [BigInt(16_000_000), BigInt(20_000_000)];

/** Every send creates a permanent PricePoint: test on localnet, not on the devnet demo product. */
export function PriceControls({
  program,
  product,
  price,
  signer,
}: {
  program: Program<Axios>;
  product: PublicKey;
  price: bigint | null;
  signer: PublicKey | null;
}) {
  const { busy, run } = useRun();
  const [text, setText] = useState("");
  const typed = positiveAmount(text);
  // set_price of 0 or of the current price fails with InvalidPrice (D3).
  const canSet = (v: bigint | null): v is bigint => !!signer && !busy && price !== null && v !== null && v !== price;
  const send = (newPrice: bigint) => run(() => buildSetPrice({ program, authority: signer!, product, newPrice }));

  return (
    <Card title="Price">
      <p className="text-sm text-muted">Current price</p>
      <p className="text-2xl font-semibold tabular-nums">{price === null ? "…" : formatTusdc(price)}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {PRESETS.map((v) => (
          <button key={v.toString()} type="button" className={BTN} disabled={!canSet(v)} onClick={() => void send(v)}>
            {formatTusdc(v)}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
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
        <button type="submit" className={BTN} disabled={!canSet(typed)}>
          Set price
        </button>
      </form>
    </Card>
  );
}
