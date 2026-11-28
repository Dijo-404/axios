"use client";

import { useState, type ReactNode } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import type { AgentRun } from "@/agent/types";
import { Button } from "@/components/ui/Button";
import { Stat } from "@/components/ui/Stat";
import { cx } from "@/components/ui/styles";
import { formatTusdc } from "@/lib/format";
import { rebateCost, type PointLike, type ReceiptLike } from "@/lib/rebate";
import { buildSetPrice } from "@/lib/tx";
import { useProgram } from "@/hooks/useProgram";
import { useSendTx } from "@/hooks/useSendTx";
import { listingRationale, marginalCost } from "./cost";
import { ReadAloud } from "@/components/voice/ReadAloud";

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
  chart,
}: {
  run: AgentRun | null;
  productKey: PublicKey | null;
  price: bigint | null; // current product.price
  receipts: ReceiptLike[];
  points: PointLike[];
  now: bigint | null;
  graceSecs: bigint | null;
  merchantMode: boolean;
  /** The cost chart, laid out beside the exposure. */
  chart: ReactNode;
}) {
  const program = useProgram();
  const sendTx = useSendTx();
  const { publicKey } = useWallet();
  const [busy, setBusy] = useState(false);

  const proposal = run?.decision.proposal;
  if (!run || !proposal)
    return (
      <Split chart={chart}>
        <p className="max-w-sm text-lg text-body">No proposal yet. A cheaper rival listing produces one.</p>
        <Stat label="Checkout price now" value={price} unit="tUSDC" size="lg" className="mt-8" />
      </Split>
    );

  const p = BigInt(proposal.new_price);
  // Recomputed live: the logged exposure was right at run time, but receipts may have been claimed or expired since.
  const live = now !== null ? rebateCost(p, receipts, now) : null;
  const marginal = now !== null && graceSecs !== null ? marginalCost(p, receipts, points, now, graceSecs) : null;
  const n = live?.receiptsAffected ?? 0;
  // The logged cost sentence can be stale and repeats the live one above it, so only the listing part is shown.
  const why = listingRationale(proposal.rationale);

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

  const match = run.decision.match;
  const rival = BigInt(run.decision.observed_base_units ?? proposal.new_price);

  return (
    <div className="flex flex-col gap-8">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-hairline-strong py-4 sm:grid-cols-3">
        <Fact term="Rival price">
          <span className="num text-3xl tracking-[-0.03em] text-fg">{formatTusdc(rival)}</span>
          <a
            href={run.url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 block truncate text-sm text-fg underline decoration-fg/40 underline-offset-4 hover:decoration-fg"
            title={run.url}
          >
            {run.extracted?.title || "rival listing"}
          </a>
        </Fact>
        {match && (
          <Fact term="Model verdict">
            <span className="text-3xl font-medium tracking-[-0.03em] text-fg">
              {match.same_item ? "Same item" : "Different item"}
            </span>
            <span className="mt-1 block text-sm text-body">
              confidence <span className="num text-fg">{match.confidence.toFixed(2)}</span>
            </span>
          </Fact>
        )}
        <Fact term="Checkout price now" className="col-span-2 sm:col-span-1">
          <span className="num text-3xl tracking-[-0.03em] text-fg">{price === null ? "—" : formatTusdc(price)}</span>
          <span className="mt-1 block text-sm text-body">tUSDC, until you approve</span>
        </Fact>
      </dl>

      <Split chart={chart}>
        <Stat label={`Total exposure at ${formatTusdc(p)}`} value={live ? live.cost : null} unit="tUSDC" size="xl" />
        <p className="mt-4 max-w-md font-display text-2xl font-medium leading-tight tracking-[-0.03em] text-fg">
          {live
            ? `Cutting to ${formatTusdc(p)} costs ${formatTusdc(live.cost)} tUSDC across ${n} open receipt${n === 1 ? "" : "s"}`
            : `Cutting to ${formatTusdc(p)}: loading receipts…`}
        </p>
        {marginal !== null && (
          <p className="mt-2 text-sm text-body">
            Marginal vs current best point: <span className="num text-fg">{formatTusdc(marginal)}</span> tUSDC
          </p>
        )}
        <p className="mt-3 max-w-md text-sm text-muted">{why}</p>
        <div className="mt-8 flex flex-col items-start gap-2">
          <Button
            variant="arrow"
            size="lg"
            onClick={approve}
            disabled={!merchantMode || busy || price === null || p === price || !productKey}
          >
            {busy ? "Approving…" : `Approve: set price to ${formatTusdc(p)}`}
          </Button>
          {live && (
            <ReadAloud
              text={`Cutting to ${formatTusdc(p)} costs ${formatTusdc(live.cost)} tUSDC across ${n} open receipt${n === 1 ? "" : "s"}. ${why}`}
              disabled={!merchantMode}
            />
          )}
          {price !== null && p === price && (
            <p className="text-sm text-muted">The price is already {formatTusdc(p)}.</p>
          )}
        </div>
      </Split>
    </div>
  );
}

function Fact({ term, className, children }: { term: string; className?: string; children: ReactNode }) {
  return (
    <div className={cx("min-w-0", className)}>
      <dt className="label-mono text-muted">{term}</dt>
      <dd className="mt-2">{children}</dd>
    </div>
  );
}

/** Text on the left, chart on the right (stacked on phones). */
function Split({ chart, children }: { chart: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center">
      <div>{children}</div>
      <div className="rounded-card bg-cream p-4 sm:p-5">{chart}</div>
    </div>
  );
}
