"use client";

import { Checkout } from "@/components/buyer/Checkout";
import { PRODUCT } from "@/components/buyer/common";
import PayQr from "@/components/buyer/PayQr";
import PollarCheckout from "@/components/buyer/PollarCheckout";
import { ProductCard } from "@/components/buyer/ProductCard";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import type { Product } from "@/lib/accounts";

export default function ProductPage() {
  const program = useProgram();
  const product = useLiveAccount(PRODUCT, (d) => program.coder.accounts.decode<Product>("product", d));

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-10 pb-24 sm:pt-14">
      {!PRODUCT ? (
        <p className="text-error">NEXT_PUBLIC_PRODUCT is missing or invalid.</p>
      ) : product.data ? (
        <>
          <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <ProductCard product={product.data} />
            </div>
            <div className="lg:sticky lg:top-28 lg:col-span-5 lg:mt-14">
              <Checkout productKey={PRODUCT} product={product.data} />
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
              <PayQr product={process.env.NEXT_PUBLIC_PRODUCT!} />
              <PollarCheckout product={process.env.NEXT_PUBLIC_PRODUCT!} />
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
