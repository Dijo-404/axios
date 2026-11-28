"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { buttonClass } from "@/components/ui/styles";
import { useProgram } from "@/hooks/useProgram";
import { formatTusdc } from "@/lib/format";
import { claimable, type PointLike, type ReceiptLike } from "@/lib/rebate";
import { buildClaim } from "@/lib/tx";
import { claimDisabledReason } from "./claimReason";
import { TxButton } from "./TxButton";

export function ClaimButton({
  receipt,
  data,
  best,
  points,
  now,
  grace,
  onClaimed,
}: {
  receipt: PublicKey;
  data: ReceiptLike;
  best: PointLike | null;
  points: PointLike[];
  now: bigint;
  grace: bigint;
  /** Called once the claim confirms, with its signature and the amount shown on the button (for the success moment). */
  onClaimed?: (signature: string, amount: bigint) => void;
}) {
  const program = useProgram();
  const { publicKey } = useWallet();
  const amount = best ? claimable(data, best) : BigInt(0);
  const enabled = best !== null && amount > BigInt(0);

  return (
    <div>
      <TxButton
        // Nothing to claim: the quiet secondary pill, so the one live Claim on the page stands out.
        className={buttonClass({ variant: enabled ? "primary" : "secondary", className: "w-full" })}
        disabled={!enabled || !publicKey}
        build={() => {
          if (!publicKey || !best) throw new Error("Nothing to claim");
          return buildClaim({ program, signer: publicKey, receipt, pointIndex: best.index });
        }}
        onDone={(signature) => onClaimed?.(signature, amount)}
      >
        {enabled ? `Claim ${formatTusdc(amount)} tUSDC` : "Claim"}
      </TxButton>
      {!enabled && <p className="mt-2 text-xs text-muted">{claimDisabledReason(data, points, now, grace)}</p>}
    </div>
  );
}
