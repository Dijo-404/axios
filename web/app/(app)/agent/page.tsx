"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import type { AgentRun, RunsResponse } from "@/agent/types";
import {
  fetchPricePoints,
  fetchReceiptsByProduct,
  toPointLike,
  toReceiptLike,
  type Merchant,
  type Product,
} from "@/lib/accounts";
import type { PointLike, ReceiptLike } from "@/lib/rebate";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { CostChart } from "@/components/agent/CostChart";
import { PolicyCard } from "@/components/agent/PolicyCard";
import { ProposalCard } from "@/components/agent/ProposalCard";
import { RunLog } from "@/components/agent/RunLog";
import { RunNowButton } from "@/components/agent/RunNowButton";
import { costCurve } from "@/components/agent/cost";

function envKey(v: string | undefined): PublicKey | null {
  try {
    return v ? new PublicKey(v) : null;
  } catch {
    return null;
  }
}
// Literal access so Next.js inlines NEXT_PUBLIC_* into the bundle. MERCHANT is the Merchant PDA (D7).
const MERCHANT = envKey(process.env.NEXT_PUBLIC_MERCHANT);
const PRODUCT = envKey(process.env.NEXT_PUBLIC_PRODUCT);

const big = (x: { toString(): string }) => BigInt(x.toString());
const nowSec = () => BigInt(Math.floor(Date.now() / 1000));
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function getRuns(query: string): Promise<RunsResponse> {
  const res = await fetch(`/api/agent/runs${query}`, { cache: "no-store" });
  return (await res.json()) as RunsResponse;
}

interface Log {
  runs: AgentRun[];
  proposals: AgentRun[];
  base: string | null;
  error: string | null;
}

export default function AgentPage() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const merchant = useLiveAccount(MERCHANT, (d) => program.coder.accounts.decode<Merchant>("merchant", d));
  const product = useLiveAccount(PRODUCT, (d) => program.coder.accounts.decode<Product>("product", d));
  const merchantMode = !!publicKey && !!merchant.data && publicKey.equals(merchant.data.authority);

  // Date.now() only in callbacks: under cacheComponents it must not run during prerender.
  const [now, setNow] = useState<bigint | null>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(nowSec()), 5_000);
    return () => clearInterval(id);
  }, []);

  // Receipts and points reload whenever the live Merchant or Product changes (buy, claim, set_price, attest).
  const [chain, setChain] = useState<{ loaded: boolean; receipts: ReceiptLike[]; points: PointLike[]; error: string | null }>(
    { loaded: false, receipts: [], points: [], error: null },
  );
  useEffect(() => {
    if (!PRODUCT) return;
    let live = true;
    Promise.all([fetchReceiptsByProduct(program, PRODUCT), fetchPricePoints(program, PRODUCT)]).then(
      ([rs, ps]) => {
        if (!live) return;
        setChain({
          loaded: true,
          receipts: rs.map((r) => toReceiptLike(r.account)),
          points: ps.map((p) => toPointLike(p.account)),
          error: null,
        });
        setNow(nowSec());
      },
      (e) => live && setChain((c) => ({ ...c, error: errText(e) })),
    );
    return () => {
      live = false;
    };
  }, [program, merchant.data, product.data]);

  const [log, setLog] = useState<Log>({ runs: [], proposals: [], base: null, error: null });
  const [fresh, setFresh] = useState<{ runs: AgentRun[]; base: string | null }>({ runs: [], base: null });
  const loadRuns = useCallback(async () => {
    try {
      const [all, proposals] = await Promise.all([getRuns(""), getRuns("?action=propose")]);
      setLog({
        runs: all.runs,
        proposals: proposals.runs,
        base: all.evidenceBaseUrl ?? null,
        error: all.ok ? null : (all.error ?? "run log unavailable"),
      });
    } catch (e) {
      setLog((l) => ({ ...l, error: errText(e) }));
    }
  }, []);
  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const onRuns = (runs: AgentRun[], base: string | null) => {
    if (runs.length) setFresh((f) => ({ runs: [...runs, ...f.runs], base: base ?? f.base }));
    void loadRuns();
  };

  // Without Supabase the log is empty, so this session's Run now results are all there is (D10).
  const loggedIds = new Set(log.runs.map((r) => r.id));
  const runs = [...fresh.runs.filter((r) => !r.id || !loggedIds.has(r.id)), ...log.runs];
  const evidenceBase = log.base ?? fresh.base;
  const productStr = PRODUCT?.toBase58();
  const proposalRun =
    [...fresh.runs, ...log.proposals, ...log.runs].find((r) => r.action === "propose" && r.product === productStr) ??
    null;

  const price = product.data ? big(product.data.price) : null;
  const graceSecs = merchant.data ? big(merchant.data.claimGraceSecs) : null;
  const liveNow = chain.loaded ? now : null;
  const curve = price !== null && liveNow !== null ? costCurve(price, chain.receipts, liveNow) : [];
  const proposed = proposalRun?.decision.proposal ? BigInt(proposalRun.decision.proposal.new_price) : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Market Watch</h1>
        <p className="text-sm text-muted">
          The agent reads listings and suggests. Only your signature changes the checkout price.
        </p>
        <p className="text-sm">
          {merchantMode ? (
            <span className="font-medium text-green-700">Merchant mode</span>
          ) : (
            <span className="text-muted">Read-only: connect the merchant authority wallet to act.</span>
          )}
        </p>
        {(!MERCHANT || !PRODUCT) && (
          <p className="text-sm text-red-600">Set NEXT_PUBLIC_MERCHANT and NEXT_PUBLIC_PRODUCT to load on-chain data.</p>
        )}
        {(merchant.error || product.error || chain.error) && (
          <p className="text-sm text-red-600">
            Chain read failed: {merchant.error?.message ?? product.error?.message ?? chain.error}
          </p>
        )}
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Run now</h2>
        <RunNowButton merchantMode={merchantMode} onRuns={onRuns} />
      </section>

      <section className="flex flex-col gap-4 rounded-md border border-border bg-surface p-4">
        <h2 className="text-lg font-semibold">Proposal</h2>
        <ProposalCard
          run={proposalRun}
          productKey={PRODUCT}
          price={price}
          receipts={chain.receipts}
          points={chain.points}
          now={liveNow}
          graceSecs={graceSecs}
          merchantMode={merchantMode}
        />
        <CostChart curve={curve} proposed={proposed} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Agent policy</h2>
        <PolicyCard merchant={MERCHANT} merchantMode={merchantMode} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Run log</h2>
        {log.error && (
          <p className="text-sm text-muted">
            Run log: {log.error}. Showing this session&apos;s Run now results only.
          </p>
        )}
        <RunLog runs={runs} evidenceBaseUrl={evidenceBase} />
      </section>
    </main>
  );
}
