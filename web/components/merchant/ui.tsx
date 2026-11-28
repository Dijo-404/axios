import type { ReactNode } from "react";
import type { PublicKey } from "@solana/web3.js";
import { addressUrl } from "@/lib/explorer";
import { shortKey } from "@/lib/format";
import { buttonClass, INPUT_CLASS } from "@/components/ui/styles";

// Mapped onto the ui primitives' styles (components/ui/styles.ts).
export const BTN = buttonClass({ variant: "outline", size: "sm" });
export const INPUT = `w-28 ${INPUT_CLASS}`;

export function Card({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`glass rounded-panel p-5 ${className}`}>
      <h2 className="mb-3 text-lg font-light text-fg">{title}</h2>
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
