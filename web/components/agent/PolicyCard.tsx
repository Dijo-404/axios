"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProgramAccount } from "@anchor-lang/core";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { DataTable } from "@/components/ui/DataTable";
import type { AgentPolicy } from "@/lib/accounts";
import { addressUrl } from "@/lib/explorer";
import { shortKey } from "@/lib/format";
import { buildUpdateAgent } from "@/lib/tx";
import { useOnRefetch } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { useSendTx } from "@/hooks/useSendTx";

/** Every AgentPolicy of the merchant, with Revoke / Re-activate (update_agent with the current bounds). */
export function PolicyCard({ merchant, merchantMode }: { merchant: PublicKey | null; merchantMode: boolean }) {
  const program = useProgram();
  const sendTx = useSendTx();
  const { publicKey } = useWallet();
  const [policies, setPolicies] = useState<ProgramAccount<AgentPolicy>[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // fetchAgentPolicy needs the agent key, which is not public: list by merchant (offset 8) instead.
  const load = useCallback(() => {
    if (!merchant) return;
    program.account.agentPolicy
      .all([{ memcmp: { offset: 8, bytes: merchant.toBase58() } }])
      .then((ps) => {
        setPolicies(ps);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [program, merchant]);
  useEffect(load, [load]);
  useOnRefetch(load);

  async function setActive(p: ProgramAccount<AgentPolicy>, active: boolean) {
    if (!publicKey || !merchant) return;
    setBusy(p.publicKey.toBase58());
    try {
      await sendTx(
        await buildUpdateAgent({
          program,
          authority: publicKey,
          merchant,
          agent: p.account.agent,
          maxDropBps: p.account.maxDropBps,
          cooldownSecs: p.account.cooldownSecs,
          active,
        }),
      );
    } catch {
      // useSendTx already toasted the error.
    } finally {
      setBusy(null);
    }
  }

  if (!merchant) return <p className="text-sm text-muted">Set NEXT_PUBLIC_MERCHANT to see agent policies.</p>;
  if (error) return <p className="text-sm text-red-600">Could not load agent policies: {error}</p>;
  if (!policies) return <p className="text-sm text-muted">Loading agent policies…</p>;
  if (policies.length === 0) return <p className="text-sm text-muted">No agent granted yet.</p>;

  return (
    <DataTable>
      <thead>
        <tr>
          <th>Agent</th>
          <th>Max drop (bps)</th>
          <th>Cooldown (s)</th>
          <th>Last attest</th>
          <th>Attests</th>
          <th>Active</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {policies.map((p) => {
          const a = p.account;
          const last = Number(a.lastAttestTs.toString());
          const key = p.publicKey.toBase58();
          return (
            <tr key={key}>
              <td>
                <a href={addressUrl(a.agent)} target="_blank" rel="noreferrer" className="font-mono text-sky-600 underline">
                  {shortKey(a.agent)}
                </a>
              </td>
              <td>{a.maxDropBps}</td>
              <td>{a.cooldownSecs.toString()}</td>
              <td>{last > 0 ? new Date(last * 1000).toLocaleString() : "never"}</td>
              <td>{a.attestCount.toString()}</td>
              <td>{a.active ? "true" : "false"}</td>
              <td>
                <button
                  type="button"
                  onClick={() => setActive(p, !a.active)}
                  disabled={!merchantMode || busy !== null}
                  className="rounded-md border border-border px-3 py-1 text-xs font-medium disabled:opacity-40"
                >
                  {busy === key ? "Sending…" : a.active ? "Revoke" : "Re-activate"}
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}
