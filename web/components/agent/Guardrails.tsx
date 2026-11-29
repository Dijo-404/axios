"use client";

import type { AgentRun, Guardrail } from "@/agent/types";
import { Chip, type Tint } from "@/components/merchant/ui";

// The chip text names the status, so colour is never the only signal.
const STATUS: Record<Guardrail["status"], Tint> = { pass: "mint", fail: "coral", skip: "quiet" };

/** Every safety check of the newest traced run per watched listing (one tick logs one row per listing). Runs logged before the guardrails have no trace and are passed over. */
export function Guardrails({ runs }: { runs: AgentRun[] }) {
  const latest = new Map<string, AgentRun>();
  for (const r of runs) if (r.decision.guardrails?.length && !latest.has(r.url)) latest.set(r.url, r);
  if (!latest.size) return <p className="text-muted">No guardrail trace yet. Run the agent to see every check.</p>;
  return (
    <div className="space-y-6">
      {/* 3 = the watchlist size; older URLs (another demo price) would only push the current ones down. */}
      {[...latest.values()].slice(0, 3).map((run) => (
        <div key={run.url}>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="label-mono">{run.kind.replace("_", " ")}</span>
            <span className="min-w-0 break-all">{run.url}</span>
            <span>{run.created_at ? new Date(run.created_at).toLocaleString() : "just now"}</span>
            <span>
              outcome <strong className="font-medium text-fg">{run.action}</strong>
            </span>
          </p>
          <ul className="mt-3 divide-y divide-hairline rounded-card border border-hairline bg-surface-soft">
            {run.decision.guardrails!.map((c) => (
              <li key={c.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
                <span className="label-mono w-40 shrink-0 text-muted">{c.label}</span>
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
      ))}
    </div>
  );
}
