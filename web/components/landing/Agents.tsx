import type { ReactNode } from "react";
import { Panel } from "@/components/ui/Panel";
import { RevealText } from "@/components/ui/RevealText";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { Spotlight } from "@/components/ui/Spotlight";
import { Tilt } from "@/components/ui/Tilt";

/** 03 Agents: the forest band, with a lavender card (Market Watch) and a mint card (Claim Keeper). */
export function Agents() {
  return (
    <section aria-labelledby="agents-title" className="tone-forest py-16 md:py-24">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div>
            <SectionLabel index="03">Agents</SectionLabel>
            <RevealText id="agents-title" className="mt-6 text-[clamp(2.25rem,4.6vw,3.75rem)] leading-[1.02] tracking-[-0.04em]">
              Two agents. Each one is bounded on-chain.
            </RevealText>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-body">
              Neither agent can send money anywhere except the buyer&apos;s account. The language model gets read-only
              tools and no signing key.
            </p>
          </div>
          <Blueprint />
        </div>
        <div className="mt-12 grid gap-4 md:mt-16 md:grid-cols-2 md:gap-6">
          <AgentCard
            tone="lavender"
            kind="AI agent"
            name="Market Watch"
            body="Reads rival listings through Firecrawl and asks Claude Haiku whether each one is the same item. A cheaper listing from the store itself becomes an on-chain price point; a rival's price becomes a proposal for the merchant."
            rules={[
              ["Floor", "Never below the price minus 20%"],
              ["Cooldown", "One attestation per 60 s"],
              ["Revocation", "The merchant can switch it off"],
              ["Evidence", "A hash of the listing, stored on-chain"],
            ]}
          />
          <AgentCard
            tone="mint"
            kind="Plain code, no model"
            name="Claim Keeper"
            body="Listens for price drops and claims the rebate for every buyer who opted in, within seconds. You don't have to be watching."
            rules={[
              ["Claims for", "Receipts that name it as delegate"],
              ["Pays", "Only the buyer's own token account"],
              ["Holds", "No tUSDC; it pays only network fees"],
              ["Revocation", "The buyer can remove it"],
            ]}
          />
        </div>
      </div>
    </section>
  );
}

function AgentCard({
  tone,
  kind,
  name,
  body,
  rules,
}: {
  tone: "lavender" | "mint";
  kind: string;
  name: string;
  body: string;
  rules: [string, ReactNode][];
}) {
  // Signature cards answer the pointer: a slight tilt and a soft light that follows it (mouse only, off when reduced).
  return (
    <Tilt>
      <Spotlight className="h-full rounded-feature">
        <Panel as="article" tone={tone} className="flex h-full flex-col">
          <p className="label-mono text-muted">{kind}</p>
          <h3 className="mt-3 font-display text-[clamp(2rem,3.4vw,2.75rem)] leading-none tracking-[-0.04em] text-fg">{name}</h3>
          <p className="mb-8 mt-5 max-w-lg text-[15px] leading-relaxed text-body">{body}</p>
          <dl className="mt-auto border-t border-hairline pt-2 text-[15px]">
            {rules.map(([term, value]) => (
              <div
                key={term}
                className="flex flex-col gap-1 border-b border-hairline py-3 last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
              >
                <dt className="label-mono shrink-0 text-muted">{term}</dt>
                <dd className="text-fg sm:text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </Spotlight>
    </Tilt>
  );
}

/** BusyBox-style blueprint: a glass wireframe cube (the program) with thin arrows in from each agent and one out to the buyer. */
function Blueprint() {
  const line = { stroke: "var(--color-fg)", strokeOpacity: 0.7, strokeWidth: 1 } as const;
  return (
    <svg viewBox="0 0 560 300" aria-hidden className="hidden w-full md:block" fill="none">
      <defs>
        <marker id="bp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M1 1 9 5 1 9" stroke="var(--color-fg)" strokeWidth="1.2" fill="none" />
        </marker>
      </defs>
      {/* Grid ticks */}
      <path d="M20 280H540" {...line} strokeOpacity={0.3} strokeDasharray="2 6" />
      {/* Cube: front square, back square offset up-right, back edges dashed. */}
      <g {...line}>
        <path d="M268 86h80v80h-80z" fill="var(--color-fg)" fillOpacity="0.04" strokeDasharray="4 4" />
        <path d="M240 110h80v80h-80z" fill="var(--color-fg)" fillOpacity="0.07" />
        <path d="M240 110 268 86M320 110 348 86M320 190 348 166" />
        <path d="M240 190 268 166" strokeDasharray="4 4" />
      </g>
      <circle cx="294" cy="138" r="9" fill="var(--color-coral)" />
      <text x="294" y="218" textAnchor="middle" className="font-mono" fontSize="11" letterSpacing="1" fill="var(--color-muted)">
        SOLANA PROGRAM
      </text>
      <text x="294" y="74" textAnchor="middle" className="font-mono" fontSize="11" letterSpacing="1" fill="var(--color-fg)">
        AGENTPOLICY
      </text>
      {/* Agents in */}
      <Pill x={20} y={52} w={132} label="Market Watch" />
      <Pill x={20} y={208} w={132} label="Claim Keeper" />
      <path d="M152 66c40 0 60 56 84 60" {...line} markerEnd="url(#bp-arrow)" />
      <path d="M152 222c40 0 60-42 84-46" {...line} markerEnd="url(#bp-arrow)" />
      <text x="160" y="50" className="font-mono" fontSize="10.5" fill="var(--color-muted)">
        attest_price
      </text>
      <text x="160" y="250" className="font-mono" fontSize="10.5" fill="var(--color-muted)">
        claim
      </text>
      {/* Out to the buyer only */}
      <path d="M352 150h84" {...line} markerEnd="url(#bp-arrow)" />
      <text x="356" y="140" className="font-mono" fontSize="10.5" fill="var(--color-muted)">
        pays only
      </text>
      <Pill x={440} y={136} w={110} label="The buyer" />
    </svg>
  );
}

function Pill({ x, y, w, label }: { x: number; y: number; w: number; label: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={28} rx={14} fill="var(--color-surface)" stroke="var(--color-hairline-strong)" />
      <text x={x + w / 2} y={y + 18.5} textAnchor="middle" fontSize="13" fill="var(--color-fg)">
        {label}
      </text>
    </g>
  );
}
