"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import type { AgentRun } from "@/agent/types";
import { formatTusdc } from "@/lib/format";
import { rebateCost, type PointLike, type ReceiptLike } from "@/lib/rebate";
import { buildSetPrice } from "@/lib/tx";
import { useProgram } from "@/hooks/useProgram";
import { useSendTx } from "@/hooks/useSendTx";
import { marginalCost } from "./cost";

/** The newest proposal, re-priced live from on-chain receipts. Approve is the only path from a rival price to a price record. */
export function ProposalCard({
  run,
  productKey,
  price,
  receipts,
  points,
  now,
  graceSecs,
  merchantMode,
}: {
  run: AgentRun | null;
  productKey: PublicKey | null;
  price: bigint | null; // current product.price
  receipts: ReceiptLike[];
  points: PointLike[];
  now: bigint | null;
  graceSecs: bigint | null;
  merchantMode: boolean;
}) {
  const program = useProgram();
  const sendTx = useSendTx();
  const { publicKey } = useWallet();
  const [busy, setBusy] = useState(false);

  const proposal = run?.decision.proposal;
  if (!proposal) return <p className="text-sm text-muted">No proposal yet. A cheaper rival listing produces one.</p>;

  const p = BigInt(proposal.new_price);
  // Recomputed live: the logged exposure was right at run time, but receipts may have been claimed or expired since.
  const live = now !== null ? rebateCost(p, receipts, now) : null;
  const marginal = now !== null && graceSecs !== null ? marginalCost(p, receipts, points, now, graceSecs) : null;
  const n = live?.receiptsAffected ?? 0;

  async function approve() {
    if (!publicKey || !productKey) return;
    setBusy(true);
    try {
      await sendTx(await buildSetPrice({ program, authority: publicKey, product: productKey, newPrice: p }));
    } catch {
      // useSendTx already toasted the error.
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">Total exposure at p</p>
      <p className="text-lg font-semibold">
        {live
          ? `cutting to ${formatTusdc(p)} costs ${formatTusdc(live.cost)} tUSDC across ${n} open receipt${n === 1 ? "" : "s"}`
          : `cutting to ${formatTusdc(p)}: loading receipts…`}
      </p>
      {marginal !== null && (
        <p className="text-sm">marginal vs current best point: {formatTusdc(marginal)} tUSDC</p>
      )}
      <p className="text-sm text-muted">{proposal.rationale}</p>
      <button
        type="button"
        onClick={approve}
        disabled={!merchantMode || busy || price === null || p === price || !productKey}
        className="w-fit rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-40"
      >
        {busy ? "Approving…" : `Approve: set price to ${formatTusdc(p)}`}
      </button>
      {price !== null && p === price && <p className="text-xs text-muted">The price is already {formatTusdc(p)}.</p>}
    </div>
  );
}
