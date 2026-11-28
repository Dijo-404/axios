"use client";

import { useMemo } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { AccountLayout } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { Activity } from "@/components/merchant/Activity";
import { DemoWindowBanner, DemoWindowToggle, isDemoWindow } from "@/components/merchant/DemoWindowToggle";
import { useFetched } from "@/components/merchant/hooks";
import { lastClaimSigners } from "@/components/merchant/logic";
import { PriceControls } from "@/components/merchant/PriceControls";
import { PriceHistory } from "@/components/merchant/PriceHistory";
import { ReceiptsTable } from "@/components/merchant/ReceiptsTable";
import { StatCards } from "@/components/merchant/StatCards";
import { VaultControls } from "@/components/merchant/VaultControls";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { fetchPricePoints, fetchReceiptsByProduct, type Merchant, type Product } from "@/lib/accounts";
import { fetchHistory } from "@/lib/events";
import { shortKey } from "@/lib/format";

function envKey(value: string | undefined): PublicKey | null {
  try {
    return value ? new PublicKey(value) : null;
  } catch {
    return null;
  }
}

// Literal access so Next.js inlines them. NEXT_PUBLIC_MERCHANT is the Merchant PDA, not a wallet (D7).
const MERCHANT = envKey(process.env.NEXT_PUBLIC_MERCHANT);
const PRODUCT = envKey(process.env.NEXT_PUBLIC_PRODUCT);
const KEEPER = envKey(process.env.NEXT_PUBLIC_KEEPER_PUBKEY)?.toBase58() ?? null;

const big = (bn: { toString(): string }) => BigInt(bn.toString());

export default function MerchantPage() {
  if (!MERCHANT || !PRODUCT) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <h1 className="text-2xl font-semibold">Merchant dashboard</h1>
        <p className="mt-4 text-red-600">Set NEXT_PUBLIC_MERCHANT and NEXT_PUBLIC_PRODUCT (run the setup script).</p>
      </main>
    );
  }
  return <Dashboard merchant={MERCHANT} product={PRODUCT} />;
}

function Dashboard({ merchant, product }: { merchant: PublicKey; product: PublicKey }) {
  const program = useProgram();
  const { connection } = useConnection();
  const { publicKey } = useWallet();

  const m = useLiveAccount(merchant, (d) => program.coder.accounts.decode<Merchant>("merchant", d));
  const p = useLiveAccount(product, (d) => program.coder.accounts.decode<Product>("product", d));
  const vault = useLiveAccount(m.data?.vault, (d) => AccountLayout.decode(d).amount).data;

  const merchantAcc = m.data;
  const productAcc = p.data;
  const reserved = merchantAcc ? big(merchantAcc.reserved) : null;
  const available = vault !== null && reserved !== null ? vault - reserved : null;
  const authority = merchantAcc?.authority.toBase58() ?? null;
  // Compare with merchant.authority, never with the PDA (D7).
  const signer = publicKey && authority === publicKey.toBase58() ? publicKey : null;

  // Live account changes (a buy or claim from another tab) also trigger the list refetches.
  const merchantKey = merchantAcc ? `${merchantAcc.reserved.toString()}:${merchantAcc.totalPaid.toString()}` : "";
  const pointCount = productAcc?.pointCount.toString() ?? "";
  const points = useFetched(() => fetchPricePoints(program, product), pointCount);
  const receipts = useFetched(() => fetchReceiptsByProduct(program, product), merchantKey);
  // One getTransaction per signature: keep the limit at 25, debounce, never poll on a timer.
  const history = useFetched(() => fetchHistory(connection, program, merchant, 25), `${merchantKey}|${pointCount}`, 1000);
  const claimSigners = useMemo(() => lastClaimSigners(history.data ?? []), [history.data]);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold">Merchant dashboard</h1>
        <p className="mt-1 text-sm text-muted">
          Merchant <span className="font-mono">{shortKey(merchant)}</span> · product{" "}
          <span className="font-mono">{shortKey(product)}</span>
        </p>
      </div>

      {!m.loading && !merchantAcc && (
        <p className="text-red-600">{m.error?.message ?? `Merchant account ${merchant.toBase58()} not found.`}</p>
      )}
      {!p.loading && !productAcc && (
        <p className="text-red-600">{p.error?.message ?? `Product account ${product.toBase58()} not found.`}</p>
      )}
      {authority && !signer && (
        <p className="rounded-lg border border-border bg-surface p-3 text-sm">
          Connect the merchant wallet (<span className="font-mono">{shortKey(authority)}</span>) to use controls.
        </p>
      )}
      {isDemoWindow(productAcc) && <DemoWindowBanner />}

      <StatCards
        vault={vault}
        reserved={reserved}
        available={available}
        totalPaid={merchantAcc ? big(merchantAcc.totalPaid) : null}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <PriceControls
          program={program}
          product={product}
          price={productAcc ? big(productAcc.price) : null}
          signer={signer}
        />
        <DemoWindowToggle program={program} product={product} account={productAcc} signer={signer} />
        <VaultControls program={program} merchant={merchant} available={available} signer={signer} />
      </div>

      <PriceHistory points={points.data} error={points.error} authority={authority} />
      <ReceiptsTable
        program={program}
        receipts={receipts.data}
        error={receipts.error}
        claimSigners={claimSigners}
        graceSecs={merchantAcc ? big(merchantAcc.claimGraceSecs) : null}
        keeper={KEEPER}
        signer={signer}
      />
      <Activity history={history.data} error={history.error} authority={authority} keeper={KEEPER} />
    </main>
  );
}
