"use client";

import type { AgentRun, Guardrail } from "@/agent/types";
import { Chip, type Tint } from "@/components/merchant/ui";

// The chip text names the status, so colour is never the only signal.
const STATUS: Record<Guardrail["status"], Tint> = { pass: "mint", fail: "coral", skip: "quiet" };

/** Plain-language name per check; the logged label is the fallback for ids added later. */
const LABEL: Record<Guardrail["id"], string> = {
  injection: "Prompt-injection scan",
  confidence: "Model confidence",
  second_opinion: "Second opinion",
  exposure: "Exposure breaker",
  floor: "Price floor (on-chain)",
  cooldown: "Cooldown",
  policy: "Agent still allowed",
};

const ACTION: Record<string, string> = { attest: "attested", propose: "proposed a price", skip: "skipped" };

/** Why the run ended as it did. Guards prepend their reason, so reasons[0] is the deciding one; trace order is not. */
function why(run: AgentRun): string | undefined {
  return run.decision.reasons[0] ?? run.decision.guardrails?.find((c) => c.status === "fail")?.detail;
}

/** Every safety check of the newest traced run per watched listing (one tick logs one row per listing). Runs logged before the guardrails have no trace and are passed over. */
export function Guardrails({ runs }: { runs: AgentRun[] }) {
  const latest = new Map<string, AgentRun>();
  for (const r of runs) if (r.decision.guardrails?.length && !latest.has(r.url)) latest.set(r.url, r);
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-body">Every Market Watch run goes through these checks before anything binding happens.</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <Chip tint="mint" mono>pass</Chip> check ran and allowed it
          </span>
          <span className="flex items-center gap-1.5">
            <Chip tint="coral" mono>fail</Chip> check blocked an automatic attest: the run was skipped or left for the merchant to sign
          </span>
          <span className="flex items-center gap-1.5">
            <Chip tint="quiet" mono>skip</Chip> did not apply to this run
          </span>
        </p>
      </div>
      {!latest.size && <p className="text-muted">No runs yet. Press Run now to see every check.</p>}
      {/* 3 = the watchlist size; older URLs (another demo price) would only push the current ones down. */}
      {[...latest.values()].slice(0, 3).map((run) => {
        const reason = why(run);
        return (
          <div key={run.url}>
            <p className="text-[15px] text-fg">
              <strong className="font-medium">Outcome: {ACTION[run.action] ?? run.action}</strong>
              {reason && <span className="text-body"> — {reason}</span>}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span className="label-mono">{run.kind.replace("_", " ")}</span>
              <span className="min-w-0 break-all">{run.url}</span>
              <span>{run.created_at ? new Date(run.created_at).toLocaleString() : "just now"}</span>
            </p>
            <ul className="mt-3 divide-y divide-hairline rounded-card border border-hairline bg-surface-soft">
              {run.decision.guardrails!.map((c) => (
                <li key={c.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="w-48 shrink-0 text-sm font-medium text-fg">{LABEL[c.id] ?? c.label}</span>
                  <span className="shrink-0">
                    <Chip tint={STATUS[c.status]} mono>
                      {c.status}
                    </Chip>
                  </span>
                  <span className="min-w-0 break-words text-sm text-body">{c.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
