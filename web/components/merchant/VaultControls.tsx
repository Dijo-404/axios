"use client";

import { useState } from "react";
import type { Program } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { Axios } from "@/lib/idl/axios";
import { buildFundVault, buildWithdrawAvailable } from "@/lib/tx";
import { useRun } from "./hooks";
import { positiveAmount, toAmountInput } from "./logic";
import { buttonClass } from "@/components/ui/styles";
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
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canFund) void run(() => buildFundVault({ program, funder: signer!, merchant, amount: fundAmount }));
        }}
      >
        <p id="vault-fund-hint" className="text-sm text-muted">
          Fund from the connected wallet&apos;s tUSDC account.
        </p>
        <div className="flex items-center gap-2">
          <input
            aria-describedby="vault-fund-hint"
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
        </div>
      </form>
      <form
        className="mt-5 flex flex-col gap-2 border-t border-hairline pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (canWithdraw)
            void run(() => buildWithdrawAvailable({ program, authority: signer!, merchant, amount: withdrawAmount }));
        }}
      >
        <p id="vault-withdraw-hint" className="text-sm text-muted">
          Withdraw up to Available, to the merchant&apos;s proceeds account.
        </p>
        <div className="flex items-center gap-2">
          <input
            aria-describedby="vault-withdraw-hint"
            className={INPUT}
            inputMode="decimal"
            placeholder="10"
            aria-label="Withdraw amount (tUSDC)"
            value={withdraw}
            onChange={(e) => setWithdraw(e.target.value)}
          />
          <button
            type="button"
            className={buttonClass({ variant: "ghost" })}
            disabled={!signer || available === null}
            onClick={() => available !== null && setWithdraw(toAmountInput(available))}
          >
            Max
          </button>
          <button type="submit" className={BTN} disabled={!canWithdraw}>
            Withdraw
          </button>
        </div>
      </form>
    </Card>
  );
}
