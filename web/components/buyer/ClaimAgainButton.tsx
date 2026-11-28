"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { SendTxError } from "@/hooks/useSendTx";
import { useProgram } from "@/hooks/useProgram";
import { txUrl } from "@/lib/explorer";
import { shortKey } from "@/lib/format";
import { buildClaim } from "@/lib/tx";
import { cx } from "@/components/ui/styles";
import { BUTTON_SECONDARY } from "./common";
import { TxButton } from "./TxButton";

/**
 * D13: re-sends a claim on a Settled receipt with skipPreflight, so the refusal lands
 * on-chain as a failed signature with `NotOpen` in its logs. Self-contained for reuse on /claim.
 */
export function ClaimAgainButton({ receipt }: { receipt: PublicKey }) {
  const program = useProgram();
  const { publicKey } = useWallet();
  const [failed, setFailed] = useState<{ signature?: string; line: string } | null>(null);

  return (
    <div>
      <TxButton
        className={cx(BUTTON_SECONDARY, "w-full")}
        disabled={!publicKey}
        skipPreflight
        build={() => {
          if (!publicKey) throw new Error("Connect a wallet first");
          setFailed(null);
          return buildClaim({ program, signer: publicKey, receipt, pointIndex: 1 });
        }}
        onError={(e) => {
          if (!(e instanceof SendTxError)) return;
          setFailed({ signature: e.signature, line: e.logs?.find((l) => l.includes("NotOpen")) ?? e.message });
        }}
      >
        Claim again
      </TxButton>
      <p className="mt-2 text-xs text-muted">
        Shows the program refusing a second payout. The wallet may warn that it will fail: approve anyway.
      </p>
      {failed && (
        <div role="status" className="mt-3 rounded-input border border-coral-soft bg-coral-tint p-3 text-sm text-ink">
          <p className="flex items-center gap-1.5 font-medium">
            <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-3.5 text-error">
              <path d="m4.5 4.5 7 7m0-7-7 7" strokeLinecap="round" />
            </svg>
            {failed.signature ? "Refused on-chain" : "Not sent"}
          </p>
          {failed.signature && (
            <a href={txUrl(failed.signature)} target="_blank" rel="noreferrer" className="font-mono underline">
              {shortKey(failed.signature, 8)}
            </a>
          )}
          <code className="mt-1 block font-mono text-xs break-all">{failed.line}</code>
        </div>
      )}
    </div>
  );
}
