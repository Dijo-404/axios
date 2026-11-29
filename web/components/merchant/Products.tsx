"use client";

import { useState } from "react";
import Link from "next/link";
import type { Program } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import { skuText } from "@/components/buyer/common";
import { fetchProductsByMerchant } from "@/lib/accounts";
import { addressUrl } from "@/lib/explorer";
import { formatTusdc } from "@/lib/format";
import type { Axios } from "@/lib/idl/axios";
import { productPda } from "@/lib/pda";
import { buildListProduct } from "@/lib/tx";
import { useFetched, useRun } from "./hooks";
import { capPctToBps, positiveAmount, skuError, windowMinToSecs } from "./logic";
import { BTN, Card, ErrorLine, Field, INPUT, KeyLink, TxLink } from "./ui";

const shopHref = (product: PublicKey | string) => `/shop?product=${product.toString()}`;

const LINK = "text-sm font-medium text-fg underline decoration-fg/30 underline-offset-4 hover:decoration-fg";

/** list_product: the merchant authority creates a Product at ["product", merchant, sku]. Read-only without it. */
export function AddProduct({
  program,
  merchant,
  signer,
}: {
  program: Program<Axios>;
  merchant: PublicKey;
  signer: PublicKey | null;
}) {
  const { busy, run } = useRun();
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState("");
  const [cap, setCap] = useState("20");
  const [minutes, setMinutes] = useState("10");
  const [created, setCreated] = useState<PublicKey | null>(null);

  const skuErr = skuError(sku);
  const base = positiveAmount(price);
  const bps = capPctToBps(cap);
  const secs = windowMinToSecs(minutes);
  const canList = !!signer && !busy && !skuErr && base !== null && bps !== null && secs !== null;

  // Messages only once a field has text, so an untouched form is not red.
  const errSku = sku.trim() ? skuErr : null;
  const errPrice = price.trim() && base === null ? "Enter a price above 0." : null;
  const errCap = cap.trim() && bps === null ? "Enter 0.01 to 50." : null;
  const errMinutes = minutes.trim() && secs === null ? "Enter 1 minute to 90 days." : null;

  return (
    <Card title="Add product">
      <p className="text-sm text-body">List a new product on-chain with its price and price-drop guarantee.</p>
      <p className="mt-1 text-sm text-muted">
        The SKU fixes the product address, so each SKU can be listed once. Price and terms can change later.
      </p>
      <form
        className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!canList) return;
          const skuValue = sku.trim();
          const product = productPda(merchant, skuValue, program.programId)[0];
          setCreated(null);
          void run(() =>
            buildListProduct({ program, authority: signer!, merchant, sku: skuValue, price: base!, capBps: bps!, windowSecs: secs! }),
          ).then((ok) => {
            if (!ok) return;
            setCreated(product);
            setSku("");
          });
        }}
      >
        <Field label="SKU" hint="Up to 16 characters, e.g. CAMKIT-02." error={errSku}>
          <input className={`${INPUT} font-mono text-[13px]`} placeholder="CAMKIT-02" value={sku} onChange={(e) => setSku(e.target.value)} />
        </Field>
        <Field label="Price (tUSDC)" hint="What a buyer pays today." error={errPrice}>
          <input className={INPUT} inputMode="decimal" placeholder="e.g. 15.00" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Rebate cap (%)" hint="Most a buyer can get back, as a share of the price." error={errCap}>
          <input className={INPUT} inputMode="decimal" placeholder="20" value={cap} onChange={(e) => setCap(e.target.value)} />
        </Field>
        <Field label="Protection window (minutes)" hint="How long after purchase a price drop counts." error={errMinutes}>
          <input className={INPUT} inputMode="decimal" placeholder="10" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </Field>
        <div className="flex flex-col justify-end gap-1 sm:col-span-2">
          <button type="submit" className={BTN} disabled={!canList}>
            {busy ? "Listing…" : "List product"}
          </button>
          <span className="text-xs text-muted">
            {signer ? "You'll sign one transaction." : "Connect the merchant wallet to list products."}
          </span>
        </div>
      </form>
      {created && (
        <p role="status" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span>Listed:</span>
          <TxLink href={addressUrl(created)}>{created.toBase58()}</TxLink>
          <Link href={shopHref(created)} className={LINK}>
            Open in shop
          </Link>
        </p>
      )}
    </Card>
  );
}

/** Every Product under the merchant, from getProgramAccounts (Product discriminator + merchant at offset 8). */
export function ProductList({ program, merchant }: { program: Program<Axios>; merchant: PublicKey }) {
  const products = useFetched(() => fetchProductsByMerchant(program, merchant), merchant.toBase58());
  const list = [...(products.data ?? [])].sort((a, b) => skuText(a.account.sku).localeCompare(skuText(b.account.sku)));

  return (
    <Card title="Products" aside={<span className="text-sm text-muted">{products.data ? list.length : "…"}</span>}>
      <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
        {list.length === 0 && (
          <li className="py-3 text-sm text-muted">{products.data ? "No products yet. Add one above." : "Loading…"}</li>
        )}
        {list.map(({ publicKey, account: p }) => (
          <li key={publicKey.toBase58()} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <span className="flex flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-medium text-fg">{skuText(p.sku)}</span>
                <KeyLink pubkey={publicKey} />
              </span>
              <span className="text-muted">
                {formatTusdc(BigInt(p.price.toString()))} tUSDC · cap {p.capBps / 100}% · window{" "}
                {Number(p.windowSecs.toString()) / 60} min · {p.active ? "active" : "inactive"}
              </span>
            </span>
            <Link href={shopHref(publicKey)} className={LINK}>
              Open in shop
            </Link>
          </li>
        ))}
      </ul>
      <ErrorLine error={products.error} />
    </Card>
  );
}
