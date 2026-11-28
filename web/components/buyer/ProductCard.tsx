import type { Product } from "@/lib/accounts";
import { formatTusdc } from "@/lib/format";
import { maxRebate } from "@/lib/rebate";
import { skuText } from "./common";

export function ProductCard({ product }: { product: Product }) {
  const price = BigInt(product.price.toString());
  const rebate = maxRebate(price, product.capBps);
  const windowMin = Number(product.windowSecs.toString()) / 60;

  return (
    <section className="rounded-lg border border-border bg-surface p-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{skuText(product.sku)}</h1>
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium ${
            product.active ? "bg-green-100 text-green-800" : "bg-zinc-200 text-zinc-700"
          }`}
        >
          {product.active ? "Active" : "Inactive"}
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tabular-nums">{formatTusdc(price)} tUSDC</p>
      <p className="mt-2 text-sm text-muted">
        If the price drops within {windowMin} min of your purchase, the program pays you the difference, up to{" "}
        {formatTusdc(rebate)} tUSDC.
      </p>
      <dl className="mt-5 grid grid-cols-3 gap-4 text-sm">
        <div>
          <dt className="text-muted">Cap</dt>
          <dd className="font-medium tabular-nums">{product.capBps / 100} %</dd>
        </div>
        <div>
          <dt className="text-muted">Max rebate</dt>
          <dd className="font-medium tabular-nums">{formatTusdc(rebate)} tUSDC</dd>
        </div>
        <div>
          <dt className="text-muted">Window</dt>
          <dd className="font-medium tabular-nums">{windowMin} min</dd>
        </div>
      </dl>
    </section>
  );
}
