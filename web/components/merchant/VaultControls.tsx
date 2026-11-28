"use client";

import { useState } from "react";
import type { Program } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { Axios } from "@/lib/idl/axios";
import { buildFundVault, buildWithdrawAvailable } from "@/lib/tx";
import { useRun } from "./hooks";
import { positiveAmount, toAmountInput } from "./logic";
import { BTN, Card, INPUT } from "./ui";

export function VaultControls({
  program,
  merchant,
  available,
  signer,
}: {
  program: Program<Axios>;
  merchant: PublicKey;
  available: bigint | null;
  signer: PublicKey | null;
}) {
  const { busy, run } = useRun();
  const [fund, setFund] = useState("");
  const [withdraw, setWithdraw] = useState("");
  const fundAmount = positiveAmount(fund); // fund_vault(0) fails with InvalidTerms (D3)
  const withdrawAmount = positiveAmount(withdraw);
  const ready = !!signer && !busy;
  const canFund = ready && fundAmount !== null;
  // Above Available the program returns ExceedsAvailable.
  const canWithdraw = ready && withdrawAmount !== null && available !== null && withdrawAmount <= available;

  return (
    <Card title="Vault">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canFund) void run(() => buildFundVault({ program, funder: signer!, merchant, amount: fundAmount }));
        }}
      >
        <input
          className={INPUT}
          inputMode="decimal"
          placeholder="50"
          aria-label="Fund amount (tUSDC)"
          value={fund}
          onChange={(e) => setFund(e.target.value)}
        />
        <button type="submit" className={BTN} disabled={!canFund}>
          Fund
        </button>
      </form>
      <p className="mt-1 text-xs text-muted">From the connected wallet&apos;s tUSDC account.</p>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canWithdraw)
            void run(() => buildWithdrawAvailable({ program, authority: signer!, merchant, amount: withdrawAmount }));
        }}
      >
        <input
          className={INPUT}
          inputMode="decimal"
          placeholder="10"
          aria-label="Withdraw amount (tUSDC)"
          value={withdraw}
          onChange={(e) => setWithdraw(e.target.value)}
        />
        <button
          type="button"
          className={BTN}
          disabled={!signer || available === null}
          onClick={() => available !== null && setWithdraw(toAmountInput(available))}
        >
          Max
        </button>
        <button type="submit" className={BTN} disabled={!canWithdraw}>
          Withdraw
        </button>
      </form>
      <p className="mt-1 text-xs text-muted">Up to Available, to the merchant&apos;s proceeds account.</p>
    </Card>
  );
}
