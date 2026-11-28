"use client";

import { useId } from "react";
import { ProgressRing } from "@/components/charts/ProgressRing";
import { SERIES } from "@/components/charts/theme";
import { Skeleton } from "@/components/ui/Skeleton";
import { span, type RingPhase } from "./logic";

const TITLE: Record<RingPhase["kind"], string> = { window: "Protection window", claim: "Claim period", closed: "Claim window" };

/**
 * Countdown ring: the arc is the time left in the current phase (ink in the protection window, coral in the claim
 * period after it), the track is the time used. Centre: the countdown and what it counts. null = loading.
 */
export function ClaimRing({ phase }: { phase: RingPhase | null }) {
  const titleId = useId();
  if (!phase) return <Skeleton className="size-32 shrink-0 rounded-full" />;
  const left = Math.min(phase.left, phase.total);
  const summary =
    phase.kind === "closed"
      ? `Claim window closed: ${phase.caption}.`
      : `${span(left)} of ${span(phase.total)} ${phase.caption}.`;

  return (
    <figure aria-labelledby={titleId} className="flex shrink-0 flex-col items-center gap-2">
      <div aria-hidden>
        <ProgressRing
          value={phase.total > 0 ? left / phase.total : 0}
          centre={phase.value}
          caption={phase.caption}
          color={phase.kind === "claim" ? SERIES.coral : SERIES.ink}
          size={128}
          thickness={12}
          live
        />
      </div>
      <figcaption id={titleId} className="text-xs text-muted">
        {TITLE[phase.kind]}
        <span className="sr-only">: {summary}</span>
      </figcaption>
    </figure>
  );
}
