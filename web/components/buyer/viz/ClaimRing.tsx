"use client";

import { useId, useMemo } from "react";
import { useReducedMotion } from "motion/react";
import { Cell, Pie, PieChart } from "recharts";
import { Skeleton } from "@/components/ui/Skeleton";
import { CORAL, DRAW_MS, INK, TRACK } from "./chart";
import { span, type RingPhase } from "./logic";

const SIZE = 128;
const TITLE: Record<RingPhase["kind"], string> = { window: "Protection window", claim: "Claim period", closed: "Claim window" };

/**
 * Countdown ring: the arc is the time left in the current phase (ink in the protection window, coral in the claim
 * period after it), the track is the time used. Centre: the countdown and what it counts. null = loading.
 */
export function ClaimRing({ phase }: { phase: RingPhase | null }) {
  const reduce = useReducedMotion();
  const titleId = useId();
  const left = phase ? Math.min(phase.left, phase.total) : 0;
  const total = phase?.total ?? 1;
  const kind = phase?.kind ?? "closed";
  // Rebuilt only when a number changes, so a closed ring does not redraw every second.
  const data = useMemo(
    () =>
      [
        { name: "left", value: left, fill: kind === "claim" ? CORAL : INK },
        { name: "used", value: total - left, fill: TRACK },
      ].filter((d) => d.value > 0),
    [left, total, kind],
  );
  if (!phase) return <Skeleton className="size-32 shrink-0 rounded-full" />;
  const summary =
    phase.kind === "closed"
      ? `Claim window closed: ${phase.caption}.`
      : `${span(left)} of ${span(total)} ${phase.caption}.`;

  return (
    <figure aria-labelledby={titleId} className="flex shrink-0 flex-col items-center gap-2">
      <div className="relative size-32">
        <div aria-hidden>
          <PieChart width={SIZE} height={SIZE} margin={{ top: 0, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <Pie
              data={data}
              dataKey="value"
              cx="50%"
              cy="50%"
              innerRadius="70%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              paddingAngle={data.length > 1 ? 2 : 0}
              cornerRadius={6}
              stroke="none"
              isAnimationActive={!reduce}
              animationDuration={DRAW_MS}
              animationEasing="ease-out"
            >
              {data.map((d) => (
                <Cell key={d.name} fill={d.fill} />
              ))}
            </Pie>
          </PieChart>
        </div>
        <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="num text-2xl leading-none tracking-[-0.04em] text-fg">{phase.value}</span>
          <span className="mt-1 max-w-[5.5rem] text-[11px] leading-tight text-muted">{phase.caption}</span>
        </div>
      </div>
      <figcaption id={titleId} className="text-xs text-muted">
        {TITLE[phase.kind]}
        <span className="sr-only">: {summary}</span>
      </figcaption>
    </figure>
  );
}
