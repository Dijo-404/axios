import type { ReactNode } from "react";
import type { PublicKey } from "@solana/web3.js";
import { addressUrl } from "@/lib/explorer";
import { shortKey } from "@/lib/format";

export const BTN =
  "rounded border border-border px-3 py-1.5 text-sm font-medium enabled:hover:bg-background disabled:cursor-not-allowed disabled:opacity-50";
export const INPUT = "w-28 rounded border border-border bg-background px-2 py-1.5 text-sm tabular-nums";

export function Card({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-border bg-surface p-4 ${className}`}>
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** shortKey linked to the explorer, full key in the tooltip, optional role label. */
export function KeyLink({ pubkey, label }: { pubkey: PublicKey | string; label?: string | null }) {
  const key = pubkey.toString();
  return (
    <span className="whitespace-nowrap">
      <a href={addressUrl(key)} target="_blank" rel="noreferrer" title={key} className="font-mono text-sky-600 hover:underline">
        {shortKey(key)}
      </a>
      {label && <span className="ml-1 text-muted">({label})</span>}
    </span>
  );
}

export function ErrorLine({ error }: { error: Error | null }) {
  return error ? <p className="mt-2 text-sm text-red-600">{error.message}</p> : null;
}
