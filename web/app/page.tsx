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
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
      {!PRODUCT ? (
        <p>NEXT_PUBLIC_PRODUCT is missing or invalid.</p>
      ) : product.data ? (
        <>
          <ProductCard product={product.data} />
          <Checkout productKey={PRODUCT} product={product.data} />
          {/* solana-pay: <PayQr /> */}
          <PayQr product={process.env.NEXT_PUBLIC_PRODUCT!} />
          <PollarCheckout product={process.env.NEXT_PUBLIC_PRODUCT!} />
        </>
      ) : (
        <p className="text-muted">
          {product.loading ? "Loading product…" : `Product not found${product.error ? `: ${product.error.message}` : "."}`}
        </p>
      )}
    </main>
  );
}
