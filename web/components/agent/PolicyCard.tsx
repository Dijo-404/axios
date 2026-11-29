"use client";

import { useEffect, useState } from "react";
import type { ProgramAccount } from "@anchor-lang/core";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { positiveAmount, toAmountInput } from "@/components/merchant/logic";
import { BTN_SM, INPUT, KeyLink } from "@/components/merchant/ui";
import { DataTable } from "@/components/ui/DataTable";
import { StatusChip } from "@/components/ui/StatusChip";
import type { AgentBudget, AgentPolicy } from "@/lib/accounts";
import { formatTusdc } from "@/lib/format";
import { agentBudgetPda } from "@/lib/pda";
import { buildSetAgentBudget, buildUpdateAgent } from "@/lib/tx";
import { useProgram } from "@/hooks/useProgram";
import { useSendTx } from "@/hooks/useSendTx";

/**
 * Every AgentPolicy of the merchant, with Revoke / Re-activate (update_agent with the current bounds)
 * and its on-chain exposure cap (AgentBudget, set_agent_budget).
 * `policies` / `error` come from usePolicies, which the page shares with the cooldown ring.
 */
export function PolicyCard({
  merchant,
  merchantMode,
  policies,
  error,
}: {
  merchant: PublicKey | null;
  merchantMode: boolean;
  policies: ProgramAccount<AgentPolicy>[] | null;
  error: string | null;
}) {
  const program = useProgram();
  const sendTx = useSendTx();
  const { publicKey } = useWallet();
  const [busy, setBusy] = useState<string | null>(null);
  // AgentBudget per policy, same order; null = never set. Reloads whenever usePolicies refetches.
  const [budgets, setBudgets] = useState<(AgentBudget | null)[]>([]);
  useEffect(() => {
    if (!policies?.length) return;
    program.account.agentBudget
      .fetchMultiple(policies.map((p) => agentBudgetPda(p.publicKey, program.programId)[0]), "confirmed")
      .then(setBudgets)
      .catch(() => setBudgets([]));
  }, [program, policies]);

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
    <>
      <DataTable caption="Agent policies">
        <thead>
          <tr>
            <th>Agent</th>
            <th className="num">Max drop (bps)</th>
            <th className="num">Cooldown (s)</th>
            <th>Last attest</th>
            <th className="num">Attests</th>
            <th>Exposure cap</th>
            <th>Active</th>
            {/* relative: keeps the absolutely positioned sr-only label inside the table's scroll box on phones. */}
            <th className="relative">
              <span className="sr-only">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {policies.map((p, i) => {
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
                <td className="whitespace-nowrap text-muted">{budgetText(budgets[i])}</td>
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
      {merchantMode &&
        policies.map((p, i) => (
          <BudgetForm key={p.publicKey.toBase58()} merchant={merchant} policy={p} budget={budgets[i] ?? null} />
        ))}
    </>
  );
}

/** attests_today counts only inside the stored UTC day; a later day reads as 0 until the next attest rolls it. */
function usedToday(b: AgentBudget): number {
  const now = Math.floor(Date.now() / 1000);
  return Number(b.dayStart.toString()) === now - (now % 86_400) ? b.attestsToday : 0;
}

function budgetText(b: AgentBudget | null | undefined): string {
  if (!b) return "unset";
  const day = b.maxAttestsPerDay === 0 ? "no daily limit" : `${usedToday(b)}/${b.maxAttestsPerDay} today`;
  return `reserved ≤ ${formatTusdc(BigInt(b.maxReserved.toString()))} tUSDC · ${day}`;
}

/** set_agent_budget: the agent may attest only while merchant.reserved ≤ max reserved. */
function BudgetForm({
  merchant,
  policy,
  budget,
}: {
  merchant: PublicKey;
  policy: ProgramAccount<AgentPolicy>;
  budget: AgentBudget | null;
}) {
  const program = useProgram();
  const sendTx = useSendTx();
  const { publicKey } = useWallet();
  const [maxReserved, setMaxReserved] = useState("");
  const [perDay, setPerDay] = useState("");
  const [busy, setBusy] = useState(false);
  const reserved = positiveAmount(maxReserved); // 0 fails InvalidTerms; revoke is the off switch
  const day = perDay.trim() === "" ? 0 : Number(perDay);
  const valid = reserved !== null && Number.isInteger(day) && day >= 0 && day <= 0xffffffff;
  const id = `budget-${policy.publicKey.toBase58()}`;

  async function submit() {
    if (!publicKey || !valid) return;
    setBusy(true);
    try {
      await sendTx(
        await buildSetAgentBudget({
          program,
          authority: publicKey,
          merchant,
          agent: policy.account.agent,
          maxReserved: reserved!,
          maxAttestsPerDay: day,
        }),
      );
    } catch {
      // useSendTx already toasted the error.
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mt-5 flex flex-col gap-2 border-t border-hairline pt-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p id={`${id}-hint`} className="text-sm text-muted">
        Exposure cap, enforced on chain: the agent may attest only while Reserved is at or below the cap, and at most
        the given number of times per UTC day (empty or 0 = no daily limit).
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-describedby={`${id}-hint`}
          className={INPUT}
          inputMode="decimal"
          placeholder={budget ? toAmountInput(BigInt(budget.maxReserved.toString())) : "50"}
          aria-label="Max reserved (tUSDC)"
          value={maxReserved}
          onChange={(e) => setMaxReserved(e.target.value)}
        />
        <input
          aria-describedby={`${id}-hint`}
          className={INPUT}
          inputMode="numeric"
          placeholder={budget ? String(budget.maxAttestsPerDay) : "24"}
          aria-label="Attests per day"
          value={perDay}
          onChange={(e) => setPerDay(e.target.value)}
        />
        <button type="submit" className={BTN_SM} disabled={!publicKey || !valid || busy}>
          {busy ? "Sending…" : budget ? "Update cap" : "Set cap"}
        </button>
      </div>
    </form>
  );
}
