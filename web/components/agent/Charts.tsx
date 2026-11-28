"use client";

import type { ProgramAccount } from "@anchor-lang/core";
import type { AgentRun } from "@/agent/types";
import { Bars, type BarDatum } from "@/components/charts/Bars";
import { ChartCard, ChartEmpty, LiveBadge } from "@/components/charts/ChartCard";
import { Donut } from "@/components/charts/Donut";
import { ProgressRing } from "@/components/charts/ProgressRing";
import { StepLine } from "@/components/charts/StepLine";
import { SERIES } from "@/components/charts/theme";
import { useNow } from "@/components/merchant/hooks";
import type { AgentPolicy } from "@/lib/accounts";
import { formatCountdown } from "@/lib/format";
import type { PointLike } from "@/lib/rebate";
import { batches, confidenceRows, cooldownRemaining, decisionCounts, rivalSeries } from "@/lib/viz/agent";

// Colour follows the action, in palette order.
const ACTION_COLOR = { attest: SERIES.ink, propose: SERIES.coral, skip: SERIES.teal } as const;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const clock = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "this session";

/** Market Watch charts: the latest run (decisions, model confidence), the attest cooldown, and rival vs checkout. */
export function AgentCharts({
  runs,
  points,
  policies,
}: {
  /** Newest first, as the page merges them. */
  runs: AgentRun[];
  points: PointLike[];
  policies: ProgramAccount<AgentPolicy>[] | null;
}) {
  const latest = batches(runs)[0] ?? [];
  return (
    <section aria-label="Market Watch charts" className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <DecisionsChart batch={latest} />
      <ConfidenceChart batch={latest} />
      <CooldownChart policies={policies} />
      <RivalChart runs={runs} points={points} className="lg:col-span-3" />
    </section>
  );
}

function DecisionsChart({ batch }: { batch: AgentRun[] }) {
  const counts = decisionCounts(batch);
  const n = Object.fromEntries(counts.map((c) => [c.action, c.count]));
  return (
    <ChartCard
      title="Latest run"
      aside={batch.length > 0 && <span className="label-mono text-[11px] text-muted">{clock(batch[0].created_at)}</span>}
      caption={
        batch.length === 0
          ? "What the agent decided for each listing it checked."
          : n.propose
            ? "A cheaper rival is the same item: a proposal waits for your approval."
            : n.attest
              ? "Your own store listed lower: the agent attested it on-chain."
              : "Nothing to act on: every listing was skipped."
      }
      summary={
        batch.length
          ? `Latest run, ${plural(batch.length, "listing")}: ${counts.map((c) => `${c.label} ${c.count}`).join(", ")}.`
          : "No runs yet."
      }
      legend={counts.map((c) => ({ label: c.label, color: ACTION_COLOR[c.action], value: String(c.count) }))}
      empty={
        batch.length === 0 ? (
          <ChartEmpty glyph="ring" title="No runs yet" hint="Run now checks every watched listing and fills this in." className="min-h-40 sm:min-h-52" />
        ) : undefined
      }
    >
      <Donut
        slices={counts.map((c) => ({
          key: c.action,
          label: c.label,
          value: c.count,
          display: plural(c.count, "listing"),
          color: ACTION_COLOR[c.action],
        }))}
        centre={{ value: String(batch.length), caption: batch.length === 1 ? "listing checked" : "listings checked" }}
      />
    </ChartCard>
  );
}

function ConfidenceChart({ batch }: { batch: AgentRun[] }) {
  const rows = confidenceRows(batch);
  const same = rows.filter((r) => r.sameItem);
  const data: BarDatum[] = rows.map((r) => ({
    key: r.key,
    label: r.label,
    value: r.confidence,
    display: r.confidence.toFixed(2),
    sub: r.sameItem ? "same item" : "different",
    color: r.sameItem ? SERIES.ink : SERIES.coral,
  }));
  return (
    <ChartCard
      title="Model confidence"
      caption={
        rows.length === 0
          ? "How sure the model was that each listing is the item you sell."
          : `${same.length} of ${plural(rows.length, "listing")} judged the same item.`
      }
      summary={
        rows.length
          ? `Model verdicts: ${rows.map((r) => `${r.label} ${r.sameItem ? "same item" : "different item"} at ${r.confidence.toFixed(2)}`).join("; ")}.`
          : "No model verdicts."
      }
      legend={[
        { label: "Same item", color: SERIES.ink, shape: "bar" },
        { label: "Different item", color: SERIES.coral, shape: "bar" },
      ]}
      empty={
        rows.length === 0 ? (
          <ChartEmpty
            title={batch.length ? "No verdicts in this run" : "No runs yet"}
            hint="Each scraped listing gets a same-item verdict and a confidence from 0 to 1."
            className="min-h-40 sm:min-h-52"
          />
        ) : undefined
      }
    >
      <Bars data={data} domain={[0, 1]} className="h-56" />
    </ChartCard>
  );
}

function CooldownChart({ policies }: { policies: ProgramAccount<AgentPolicy>[] | null }) {
  const now = useNow();
  const policy = policies?.find((p) => p.account.active) ?? policies?.[0] ?? null;
  if (!policy || now === 0) {
    return (
      <ChartCard
        title="Attest cooldown"
        caption="The program allows one agent price per cooldown."
        summary={policies ? "No agent granted." : "Agent policy loading."}
        empty={
          <ChartEmpty
            glyph="ring"
            title={policies ? "No agent granted" : "Loading agent policy…"}
            hint={policies ? "Granting Market Watch sets its cooldown and max drop." : undefined}
            className="min-h-40 sm:min-h-52"
          />
        }
      />
    );
  }
  const a = policy.account;
  const cooldown = Number(a.cooldownSecs.toString());
  const last = Number(a.lastAttestTs.toString());
  const c = cooldownRemaining(last, cooldown, now);
  const revoked = !a.active;
  return (
    <ChartCard
      title="Attest cooldown"
      aside={!revoked && <LiveBadge />}
      caption={
        revoked
          ? "Revoked: the agent cannot attest until you re-activate it."
          : c.ready
            ? "Ready: the agent may attest a lower own-store price now."
            : `Next attest allowed in ${formatCountdown(c.remaining)}. One price per ${cooldown} s.`
      }
      summary={
        revoked
          ? "Agent revoked."
          : c.ready
            ? `Agent may attest now. Cooldown ${cooldown} seconds.`
            : `${c.remaining} seconds until the agent may attest again, of a ${cooldown} second cooldown.`
      }
    >
      <div className="flex flex-col items-center gap-5">
        <ProgressRing
          live
          value={revoked ? 0 : c.elapsed}
          color={SERIES.ink}
          centre={
            revoked || c.ready ? (
              <span className="font-display text-[1.75rem] tracking-[-0.03em]">{revoked ? "Off" : "Ready"}</span>
            ) : (
              formatCountdown(c.remaining)
            )
          }
          caption={revoked ? "agent revoked" : c.ready ? "may attest now" : "until next attest"}
          size={168}
          thickness={12}
        />
        <dl className="grid w-full grid-cols-3 gap-3 border-t border-hairline pt-4 text-center">
          {(
            [
              ["Cooldown", `${cooldown} s`],
              ["Last attest", last > 0 ? new Date(last * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "never"],
              ["Attests", a.attestCount.toString()],
            ] as const
          ).map(([term, v]) => (
            <div key={term} className="min-w-0">
              <dt className="text-xs text-muted">{term}</dt>
              <dd className="num mt-1 text-[15px] text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </ChartCard>
  );
}

function RivalChart({ runs, points, className }: { runs: AgentRun[]; points: PointLike[]; className?: string }) {
  const series = rivalSeries(runs, points);
  const last = series[series.length - 1];
  const gap = last && last.rival !== null && last.checkout !== null ? last.checkout - last.rival : null;
  return (
    <ChartCard
      className={className}
      title="Rival vs checkout"
      caption={
        series.length < 2
          ? "The cheapest same-item rival against your checkout price, one point per run."
          : gap !== null && gap > 0
            ? `In the latest run the rival was ${gap.toFixed(2)} tUSDC under your checkout price.`
            : "Your checkout price matched or beat the cheapest same-item rival in the latest run."
      }
      summary={
        series.length
          ? `Per run: ${series
              .map(
                (p) =>
                  `${new Date(p.t * 1000).toLocaleString()}: rival ${p.rival === null ? "none" : p.rival.toFixed(2)}, checkout ${p.checkout === null ? "unknown" : p.checkout.toFixed(2)} tUSDC`,
              )
              .join("; ")}.`
          : "No logged runs."
      }
      legend={[
        { label: "Checkout price", color: SERIES.ink, shape: "dot" },
        { label: "Cheapest same-item rival", color: SERIES.coral, shape: "diamond" },
      ]}
      empty={
        series.length < 2 ? (
          <ChartEmpty
            glyph="line"
            title="Needs two logged runs"
            hint={`Each logged run adds one point per line. ${series.length} so far.`}
            className="min-h-40"
          />
        ) : undefined
      }
    >
      <StepLine
        data={series.map((p) => ({ x: p.t, checkout: p.checkout, rival: p.rival }))}
        series={[
          { key: "checkout", label: "Checkout", color: SERIES.ink, marker: () => ({ shape: "circle", color: SERIES.ink }) },
          {
            key: "rival",
            label: "Rival",
            color: SERIES.coral,
            type: "linear",
            marker: (r) => (typeof r.rival === "number" ? { shape: "diamond", color: SERIES.coral } : null),
          },
        ]}
        className="h-60"
      />
    </ChartCard>
  );
}
