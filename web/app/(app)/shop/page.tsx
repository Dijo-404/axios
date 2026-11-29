"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { PublicKey } from "@solana/web3.js";
import { Checkout } from "@/components/buyer/Checkout";
import { MERCHANT, PRODUCT, skuText } from "@/components/buyer/common";
import PayQr from "@/components/buyer/PayQr";
import PollarCheckout from "@/components/buyer/PollarCheckout";
import { ProductCard } from "@/components/buyer/ProductCard";
import { useFetched } from "@/components/merchant/hooks";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { fetchProductsByMerchant, type Product } from "@/lib/accounts";
import { parseProductParam, resolveShopProduct } from "@/lib/shop";

const MAIN = "mx-auto w-full max-w-5xl flex-1 px-4 pt-10 pb-24 sm:pt-14";
const loadingNote = (
  <main className={MAIN}>
    <p role="status" className="py-24 text-center text-muted">
      Loading product…
    </p>
  </main>
);

// useSearchParams() is runtime data under cacheComponents: Suspense lets the shell prerender.
export default function ProductPage() {
  return (
    <Suspense fallback={loadingNote}>
      <Shop />
    </Suspense>
  );
}

function Shop() {
  const program = useProgram();
  const decode = (d: Buffer) => program.coder.accounts.decode<Product>("product", d);
  // ?product=<pda> shows that product only when it is a Product of NEXT_PUBLIC_MERCHANT; else the default, as before.
  const param = parseProductParam(useSearchParams().get("product"));
  const chosen = useLiveAccount(param, decode);
  const fallback = useLiveAccount(PRODUCT, decode);
  const pick = resolveShopProduct({ param, fallback: PRODUCT, merchant: MERCHANT, account: chosen.data, loading: chosen.loading });
  const productKey = pick === "param" ? param : PRODUCT;
  const product = pick === "param" ? chosen : fallback;

  if (pick === "pending") return loadingNote;
  return (
    <main className={MAIN}>
      {!productKey ? (
        <p className="text-error">NEXT_PUBLIC_PRODUCT is missing or invalid.</p>
      ) : product.data ? (
        <>
          <Picker current={productKey} />
          {/* key: a new product starts a fresh checkout (no carried-over "bought" state). */}
          <div key={productKey.toBase58()} className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <ProductCard productKey={productKey} product={product.data} />
            </div>
            <div className="lg:sticky lg:top-28 lg:col-span-5 lg:mt-14">
              <Checkout productKey={productKey} product={product.data} />
            </div>
          </div>

          <section aria-labelledby="other-ways" className="mt-20 sm:mt-24">
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 border-b border-hairline pb-5">
              <h2 id="other-ways" className="text-3xl sm:text-4xl">
                Other ways to pay
              </h2>
              <p className="text-sm text-muted">Same price, same rebate reserved on-chain.</p>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {/* solana-pay: <PayQr /> */}
              <PayQr product={productKey.toBase58()} />
              <PollarCheckout key={productKey.toBase58()} product={productKey.toBase58()} />
            </div>
          </section>
        </>
      ) : (
        <p role="status" className="py-24 text-center text-muted">
          {product.loading ? "Loading product…" : `Product not found${product.error ? `: ${product.error.message}` : "."}`}
        </p>
      )}
    </main>
  );
}

/** The merchant's products as links; hidden unless there is more than one. */
function Picker({ current }: { current: PublicKey }) {
  const program = useProgram();
  const products = useFetched(
    () => (MERCHANT ? fetchProductsByMerchant(program, MERCHANT) : Promise.resolve([])),
    MERCHANT?.toBase58() ?? "",
  );
  const list = (products.data ?? [])
    .filter((p) => p.account.active || p.publicKey.equals(current))
    .sort((a, b) => skuText(a.account.sku).localeCompare(skuText(b.account.sku)));
  if (list.length < 2) return null;
  return (
    <nav aria-label="Products" className="mb-8 flex flex-wrap items-center gap-2">
      <span className="label-mono mr-1 text-[11px] text-muted">Products</span>
      {list.map(({ publicKey, account }) => {
        const on = publicKey.equals(current);
        return (
          <Link
            key={publicKey.toBase58()}
            href={`/shop?product=${publicKey.toBase58()}`}
            aria-current={on ? "page" : undefined}
            className={`rounded-full border px-3.5 py-1.5 font-mono text-[13px] ${
              on ? "border-mint bg-mint-tint text-ink" : "border-hairline-strong bg-surface text-fg hover:border-fg"
            }`}
          >
            {skuText(account.sku)}
          </Link>
        );
      })}
    </nav>
  );
}
