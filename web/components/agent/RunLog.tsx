"use client";

import type { Action, AgentRun } from "@/agent/types";
import { txUrl } from "@/lib/explorer";

const BADGE: Record<Action, string> = {
  attest: "bg-green-100 text-green-800",
  propose: "bg-sky-100 text-sky-800",
  skip: "bg-zinc-200 text-zinc-700",
};

/** One row per Market Watch run: verdict, action, reasons, evidence and tx links. */
export function RunLog({ runs, evidenceBaseUrl }: { runs: AgentRun[]; evidenceBaseUrl: string | null }) {
  if (runs.length === 0) return <p className="text-sm text-muted">No runs yet.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {runs.map((run, i) => {
        const m = run.decision.match;
        return (
          <li key={run.id ?? `fresh-${i}`} className="rounded-md border border-border bg-surface p-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${BADGE[run.action]}`}>{run.action}</span>
              <span className="text-muted">{run.created_at ? new Date(run.created_at).toLocaleString() : "just now"}</span>
              <span className="text-muted">{run.kind}</span>
              <a href={run.url} target="_blank" rel="noreferrer" className="min-w-0 break-all text-sky-600 underline">
                {run.url}
              </a>
            </div>
            {m && (
              <div className="mt-2">
                <p>
                  LLM: <strong>{m.same_item ? "same item" : "different item"}</strong> (confidence{" "}
                  {m.confidence.toFixed(2)})
                </p>
                <ul className="ml-5 list-disc text-muted">
                  {m.reasons.map((r, j) => (
                    <li key={j}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {run.decision.reasons.length > 0 && (
              <p className="mt-2">
                <span className="text-muted">Policy: </span>
                {run.decision.reasons.join("; ")}
              </p>
            )}
            <div className="mt-2 flex gap-4">
              {evidenceBaseUrl && run.evidence_hash && (
                <a
                  href={`${evidenceBaseUrl}/${run.evidence_hash}.json`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sky-600 underline"
                >
                  Evidence
                </a>
              )}
              {run.tx_sig && (
                <a href={txUrl(run.tx_sig)} target="_blank" rel="noreferrer" className="text-sky-600 underline">
                  Transaction
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
