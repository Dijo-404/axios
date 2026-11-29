"use client";

import { useEffect, useState, type ReactNode } from "react";
import { DrawPath } from "@/components/ui/DrawPath";
import { Panel } from "@/components/ui/Panel";
import { Spotlight } from "@/components/ui/Spotlight";
import { StatusChip } from "@/components/ui/StatusChip";
import { Tilt } from "@/components/ui/Tilt";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { fetchPricePoints, toPointLike, type Merchant, type Product } from "@/lib/accounts";
import { formatTusdc } from "@/lib/format";
import { maxRebate, type PointLike } from "@/lib/rebate";
import type { PublicKey } from "@solana/web3.js";
import { MERCHANT, skuText } from "./common";
import { useNow } from "./useNow";
import { PriceSpark } from "./viz/PriceSpark";
import { ProtectionTimeline } from "./viz/ProtectionTimeline";

/** Product hero: SKU, the price as a big mono number with its history, and the coral guarantee card (the page's signature number). */
export function ProductCard({ productKey, product }: { productKey: PublicKey; product: Product }) {
  const program = useProgram();
  const now = useNow();
  const price = BigInt(product.price.toString());
  const rebate = maxRebate(price, product.capBps);
  const windowSecs = Number(product.windowSecs.toString());
  const windowMin = windowSecs / 60;
  const merchant = useLiveAccount(MERCHANT, (d) => program.coder.accounts.decode<Merchant>("merchant", d));
  const grace = merchant.data ? Number(merchant.data.claimGraceSecs.toString()) : null;

  // Read-only price history; a new PricePoint bumps point_count, which refetches it (same as ReceiptRow).
  const pointCount = product.pointCount.toString();
  const [points, setPoints] = useState<{ list: PointLike[] | null; error: string | null }>({ list: null, error: null });
  useEffect(() => {
    let current = true;
    fetchPricePoints(program, productKey).then(
      (ps) => current && setPoints({ list: ps.map((p) => toPointLike(p.account)), error: null }),
      (e) => current && setPoints((s) => ({ ...s, error: e instanceof Error ? e.message : String(e) })),
    );
    return () => {
      current = false;
    };
  }, [program, productKey, pointCount]);

  const secs = now === null ? null : Number(now);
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
      <PriceSpark
        className="mt-5 max-w-md"
        points={points.list}
        error={points.list ? null : points.error}
        price={price}
        // Whole minutes: the step line extends to now without redrawing every second.
        now={secs === null ? null : secs - (secs % 60)}
      />
      <p className="mt-6 max-w-lg text-[17px] leading-relaxed">
        At checkout the program sets your rebate aside on-chain. If the price falls before the window closes, it pays
        you the difference.
      </p>

      <Tilt max={3} className="mt-8">
        <Spotlight className="h-full rounded-feature">
          <Panel as="div" tone="coral" className="h-full">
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
            <ProtectionTimeline
              className="mt-8 border-t border-hairline pt-6"
              windowSecs={windowSecs}
              graceSecs={grace}
              now={secs}
            />
          </Panel>
        </Spotlight>
      </Tilt>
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

/** The mechanism in one line: the price steps down after you buy, and the gap (shaded) comes back to you. Draws in once. */
function DropSketch({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 176 64" fill="none" className={className}>
      <rect x="92" y="10" width="80" height="30" className="fill-fg/15" />
      <DrawPath d="M2 10h90v30h80" className="stroke-fg" strokeWidth="1.5" duration={0.8} delay={0.2} />
      <path d="M92 10h80" className="stroke-fg/50" strokeWidth="1" strokeDasharray="3 3" />
      <path d="M132 15v18m-4-4 4 4 4-4" className="stroke-fg" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="40" cy="10" r="3" className="fill-fg" />
      <path d="M2 58h170" className="stroke-fg/30" strokeWidth="1" />
      <path d="M40 54v8M172 54v8" className="stroke-fg/30" strokeWidth="1" />
    </svg>
  );
}
