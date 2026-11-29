"use client";

import type { AgentRun, Guardrail } from "@/agent/types";
import { Chip, type Tint } from "@/components/merchant/ui";

// The chip text names the status, so colour is never the only signal.
const STATUS: Record<Guardrail["status"], Tint> = { pass: "mint", fail: "coral", skip: "quiet" };

/** Every safety check of the newest run that has a trace. Runs logged before the guardrails have none and are passed over. */
export function Guardrails({ runs }: { runs: AgentRun[] }) {
  const run = runs.find((r) => r.decision.guardrails?.length);
  if (!run) return <p className="text-muted">No guardrail trace yet. Run the agent to see every check.</p>;
  const checks = run.decision.guardrails!;
  return (
    <div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span className="label-mono">{run.kind.replace("_", " ")}</span>
        <span>{run.created_at ? new Date(run.created_at).toLocaleString() : "just now"}</span>
        <span>
          outcome <strong className="font-medium text-fg">{run.action}</strong>
        </span>
      </p>
      <ul className="mt-4 divide-y divide-hairline rounded-card border border-hairline bg-surface-soft">
        {checks.map((c) => (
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
  );
}
