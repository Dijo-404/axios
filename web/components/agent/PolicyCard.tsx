"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProgramAccount } from "@anchor-lang/core";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { BTN_SM, KeyLink } from "@/components/merchant/ui";
import { DataTable } from "@/components/ui/DataTable";
import { StatusChip } from "@/components/ui/StatusChip";
import type { AgentPolicy } from "@/lib/accounts";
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
  if (error) return <p className="text-sm text-error">Could not load agent policies: {error}</p>;
  if (!policies) return <p className="text-sm text-muted">Loading agent policies…</p>;
  if (policies.length === 0) return <p className="text-sm text-muted">No agent granted yet.</p>;

  return (
    <DataTable caption="Agent policies">
      <thead>
        <tr>
          <th>Agent</th>
          <th className="num">Max drop (bps)</th>
          <th className="num">Cooldown (s)</th>
          <th>Last attest</th>
          <th className="num">Attests</th>
          <th>Active</th>
          {/* relative: keeps the absolutely positioned sr-only label inside the table's scroll box on phones. */}
          <th className="relative">
            <span className="sr-only">Action</span>
          </th>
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
                <KeyLink pubkey={a.agent} />
              </td>
              <td className="num text-fg">{a.maxDropBps}</td>
              <td className="num text-fg">{a.cooldownSecs.toString()}</td>
              <td className="whitespace-nowrap text-muted">
                {last > 0 ? new Date(last * 1000).toLocaleString() : "never"}
              </td>
              <td className="num text-fg">{a.attestCount.toString()}</td>
              <td>
                <StatusChip status={a.active ? "active" : "inactive"} />
              </td>
              <td className="text-right">
                <button
                  type="button"
                  onClick={() => setActive(p, !a.active)}
                  disabled={!merchantMode || busy !== null}
                  className={BTN_SM}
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
