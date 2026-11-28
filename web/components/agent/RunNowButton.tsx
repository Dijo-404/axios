"use client";

import { useState } from "react";
import bs58 from "bs58";
import { useWallet } from "@solana/wallet-adapter-react";
import type { AgentRun, RunsResponse } from "@/agent/types";

/** Signs `axios-run-now:<unix_ts>` with the merchant authority and triggers one Market Watch tick (D11). */
export function RunNowButton({
  merchantMode,
  onRuns,
}: {
  merchantMode: boolean;
  /** Called with the runs the tick returned (shown at once, D10); the parent then refetches the log. */
  onRuns: (runs: AgentRun[], evidenceBaseUrl: string | null) => void;
}) {
  const { signMessage } = useWallet();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!signMessage) return;
    setRunning(true);
    setError(null);
    try {
      const message = "axios-run-now:" + Math.floor(Date.now() / 1000);
      const sig = await signMessage(new TextEncoder().encode(message));
      // No client timeout: a tick can take most of the route's 60 s maxDuration.
      const res = await fetch("/api/agent/run-now", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, signature: bs58.encode(sig) }),
      });
      const body = (await res.json().catch(() => null)) as RunsResponse | null;
      onRuns(body?.runs ?? [], body?.evidenceBaseUrl ?? null);
      if (!res.ok || !body?.ok) setError(body?.error ?? `HTTP ${res.status}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  const disabled = !merchantMode || !signMessage || running;
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={run}
        disabled={disabled}
        className="w-fit rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-40"
      >
        {running ? "Running…" : "Run now"}
      </button>
      {!merchantMode && <p className="text-xs text-muted">Connect the merchant authority wallet to run the agent.</p>}
      {merchantMode && !signMessage && (
        <p className="text-xs text-muted">This wallet cannot sign messages. Use Phantom or Solflare.</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
