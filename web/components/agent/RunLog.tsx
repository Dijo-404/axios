"use client";

import type { Action, AgentRun } from "@/agent/types";
import { Chip, TxLink, type Tint } from "@/components/merchant/ui";
import { cx } from "@/components/ui/styles";
import { txUrl } from "@/lib/explorer";

// Chip tint and timeline node per action. The chip text names the action, so colour is never the only signal.
const ACTION: Record<Action, { tint: Tint; node: string }> = {
  attest: { tint: "mint", node: "bg-mint" },
  propose: { tint: "lavender", node: "bg-lavender" },
  skip: { tint: "quiet", node: "bg-surface-strong" },
};

/** One timeline entry per Market Watch run: verdict, action, reasons, evidence and tx links. */
export function RunLog({ runs, evidenceBaseUrl }: { runs: AgentRun[]; evidenceBaseUrl: string | null }) {
  if (runs.length === 0) return <p className="text-muted">No runs yet.</p>;
  return (
    <ol className="flex flex-col">
      {runs.map((run, i) => {
        const m = run.decision.match;
        const a = ACTION[run.action];
        const last = i === runs.length - 1;
        return (
          <li key={run.id ?? `fresh-${i}`} className="relative pb-8 pl-9 last:pb-0">
            {/* Rail and node. */}
            {!last && <span aria-hidden className="absolute top-5 bottom-0 left-[7px] w-px bg-hairline-strong" />}
            <span
              aria-hidden
              className={cx("absolute top-1 left-0 size-[15px] rounded-full border-[1.5px] border-ink", a.node)}
            />

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
              <Chip tint={a.tint} mono>
                {run.action}
              </Chip>
              <span className="text-muted">
                {run.created_at ? new Date(run.created_at).toLocaleString() : "just now"}
              </span>
              <span className="label-mono text-muted">{run.kind.replace("_", " ")}</span>
            </div>
            <a
              href={run.url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 block break-all font-mono text-[13px] text-fg underline decoration-fg/30 underline-offset-4 hover:decoration-fg"
            >
              {run.url}
            </a>

            {m && (
              <div className="mt-4 rounded-card border border-hairline bg-surface-soft p-4">
                <p className="text-sm text-body">
                  <span className="label-mono mr-2 text-muted">LLM</span>
                  <strong className="font-medium text-fg">{m.same_item ? "same item" : "different item"}</strong>{" "}
                  (confidence <span className="num text-fg">{m.confidence.toFixed(2)}</span>)
                </p>
                <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-body marker:text-faint">
                  {m.reasons.map((r, j) => (
                    <li key={j}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {run.decision.reasons.length > 0 && (
              <p className="mt-3 text-sm text-body">
                <span className="label-mono mr-2 text-muted">Policy</span>
                {run.decision.reasons.join("; ")}
              </p>
            )}
            {((evidenceBaseUrl && run.evidence_hash) || run.tx_sig) && (
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                {evidenceBaseUrl && run.evidence_hash && (
                  <TxLink href={`${evidenceBaseUrl}/${run.evidence_hash}.json`}>Evidence</TxLink>
                )}
                {run.tx_sig && <TxLink href={txUrl(run.tx_sig)}>Transaction</TxLink>}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
