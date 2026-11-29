"use client";

import { useEffect, useState } from "react";
import type { ProgramAccount } from "@anchor-lang/core";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { positiveAmount, toAmountInput } from "@/components/merchant/logic";
import { BTN_SM, Field, INPUT, KeyLink } from "@/components/merchant/ui";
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
      <p className="mb-4 text-sm text-body">
        The Solana program checks these on every agent attest: max price drop, cooldown between attests, and the exposure
        cap if one is set. Revoke switches the agent off at once.
      </p>
      <DataTable caption="Agent policies">
        <thead>
          <tr>
            <th>Agent</th>
            <th className="num">Max drop (%)</th>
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
                <td className="num text-fg">{a.maxDropBps / 100}</td>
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
      <div className="mt-6 border-t border-hairline pt-5">
        <h3 className="font-display text-lg font-medium tracking-[-0.02em]">Exposure cap</h3>
        <p className="mt-1 text-sm text-body">
          Limits the outstanding rebate money an agent attest can unlock. The Solana program refuses an attest while
          Reserved is above the cap, so even a leaked agent key can&apos;t unlock more.
        </p>
        {budgets.length > 0 && budgets.some((b) => !b) && (
          <p className="mt-2 text-sm text-muted">No cap set: the agent is limited only by its floor and cooldown.</p>
        )}
        {merchantMode ? (
          policies.map((p, i) => (
            <BudgetForm key={p.publicKey.toBase58()} merchant={merchant} policy={p} budget={budgets[i] ?? null} />
          ))
        ) : (
          <p className="mt-2 text-sm text-muted">Connect the merchant wallet to change this.</p>
        )}
      </div>
    </>
  );
}

/** attests_today counts only inside the stored UTC day; a later day reads as 0 until the next attest rolls it. */
function usedToday(b: AgentBudget): number {
  const now = Math.floor(Date.now() / 1000);
  return Number(b.dayStart.toString()) === now - (now % 86_400) ? b.attestsToday : 0;
}

function budgetText(b: AgentBudget | null | undefined): string {
  if (!b) return "No cap set";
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
  const validDay = Number.isInteger(day) && day >= 0 && day <= 0xffffffff;
  const valid = reserved !== null && validDay;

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
      className="mt-4 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-sm text-muted">
        Agent <KeyLink pubkey={policy.account.agent} />
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
        <Field
          label="Max reserved (tUSDC)"
          hint="The agent can't attest while Reserved is above this."
          error={maxReserved.trim() && reserved === null ? "Enter an amount above 0. Use Revoke to switch the agent off." : null}
        >
          <input
            className={INPUT}
            inputMode="decimal"
            placeholder={budget ? toAmountInput(BigInt(budget.maxReserved.toString())) : "50"}
            value={maxReserved}
            onChange={(e) => setMaxReserved(e.target.value)}
          />
        </Field>
        <Field
          label="Attests per UTC day"
          hint="Empty or 0 = no daily limit."
          error={perDay.trim() && !validDay ? "Whole number, 0 or more." : null}
        >
          <input
            className={INPUT}
            inputMode="numeric"
            placeholder={budget ? String(budget.maxAttestsPerDay) : "24"}
            value={perDay}
            onChange={(e) => setPerDay(e.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-1 sm:pt-6">
          <button type="submit" className={BTN_SM} disabled={!publicKey || !valid || busy}>
            {busy ? "Sending…" : budget ? "Update cap" : "Set cap"}
          </button>
          <span className="text-xs text-muted">You&apos;ll sign one transaction.</span>
        </div>
      </div>
    </form>
  );
}
