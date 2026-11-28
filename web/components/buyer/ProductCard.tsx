import type { ReactNode } from "react";
import { Panel } from "@/components/ui/Panel";
import { StatusChip } from "@/components/ui/StatusChip";
import type { Product } from "@/lib/accounts";
import { formatTusdc } from "@/lib/format";
import { maxRebate } from "@/lib/rebate";
import { skuText } from "./common";

/** Product hero: SKU, the price as a big mono number, and the coral guarantee card (the page's signature number). */
export function ProductCard({ product }: { product: Product }) {
  const price = BigInt(product.price.toString());
  const rebate = maxRebate(price, product.capBps);
  const windowMin = Number(product.windowSecs.toString()) / 60;

  return (
    <section aria-labelledby="product-name">
      <div className="flex flex-wrap items-center gap-3">
        <StatusChip status={product.active ? "active" : "inactive"} />
        <span className="text-sm text-muted">Price-drop guarantee included</span>
      </div>
      <h1 id="product-name" className="mt-5 text-5xl tracking-[-0.04em] sm:text-6xl">
        {skuText(product.sku)}
      </h1>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-3">
        <span className="sr-only">Price: </span>
        <span className="num text-[clamp(4.5rem,10vw,8rem)] leading-[0.95] tracking-[-0.06em] text-fg">
          {formatTusdc(price)}
        </span>
        <span className="font-mono text-lg text-muted">tUSDC</span>
      </p>
      <p className="mt-4 max-w-lg text-[17px] leading-relaxed">
        At checkout the program sets your rebate aside on-chain. If the price falls before the window closes, it pays
        you the difference.
      </p>

      <Panel as="div" tone="coral" className="mt-8">
        <DropSketch className="absolute top-8 right-8 hidden h-16 w-44 sm:top-10 sm:right-10 sm:block" />
        <p className="label-mono text-muted">Your guarantee</p>
        <p className="mt-5 text-lg text-fg">up to</p>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="num text-7xl leading-none tracking-[-0.06em] text-fg sm:text-8xl">{formatTusdc(rebate)}</span>
          <span className="text-xl text-fg">tUSDC back</span>
        </p>
        <p className="mt-3 text-lg">if the price drops within {windowMin} min</p>
        <ul aria-label="Terms" className="mt-7 flex flex-wrap gap-2">
          <Term label="Cap">{product.capBps / 100} %</Term>
          <Term label="Window">{windowMin} min</Term>
          <Term label="Max rebate">{formatTusdc(rebate)} tUSDC</Term>
        </ul>
      </Panel>
    </section>
  );
}

function Term({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="inline-flex items-baseline gap-2 rounded-full border border-hairline-strong bg-surface px-3.5 py-1.5 text-sm">
      {label}
      <span className="num text-fg">{children}</span>
    </li>
  );
}

/** The mechanism in one line: the price steps down after you buy, and the gap (shaded) comes back to you. */
function DropSketch({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 176 64" fill="none" className={className}>
      <rect x="92" y="10" width="80" height="30" className="fill-fg/15" />
      <path d="M2 10h90v30h80" className="stroke-fg" strokeWidth="1.5" />
      <path d="M92 10h80" className="stroke-fg/50" strokeWidth="1" strokeDasharray="3 3" />
      <path d="M132 15v18m-4-4 4 4 4-4" className="stroke-fg" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="40" cy="10" r="3" className="fill-fg" />
      <path d="M2 58h170" className="stroke-fg/30" strokeWidth="1" />
      <path d="M40 54v8M172 54v8" className="stroke-fg/30" strokeWidth="1" />
    </svg>
  );
}
