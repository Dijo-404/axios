"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { useProgram } from "@/hooks/useProgram";
import { shortKey } from "@/lib/format";
import { buildSetClaimDelegate } from "@/lib/tx";
import { BUTTON_SECONDARY, KEEPER } from "./common";
import { TxButton } from "./TxButton";

/** Claim Keeper opt-in for an Open receipt. `delegate` comes from toReceiptLike (null = none, D8). */
export function DelegateToggle({ receipt, delegate }: { receipt: PublicKey; delegate: string | null }) {
  const program = useProgram();
  const { publicKey } = useWallet();
  const keeper = KEEPER?.toBase58() ?? null;
  const state = delegate === null ? "off" : delegate === keeper ? "on" : `other: ${shortKey(delegate)}`;

  const send = (to: PublicKey | null) => () => {
    if (!publicKey) throw new Error("Connect a wallet first");
    return buildSetClaimDelegate({ program, buyer: publicKey, receipt, delegate: to });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>
        Claim Keeper: <span className="font-medium">{state}</span>
      </span>
      {KEEPER && delegate !== keeper && (
        <TxButton className={BUTTON_SECONDARY} disabled={!publicKey} build={send(KEEPER)}>
          Turn on
        </TxButton>
      )}
      {delegate !== null && (
        <TxButton className={BUTTON_SECONDARY} disabled={!publicKey} build={send(null)}>
          Turn off
        </TxButton>
      )}
    </div>
  );
}
