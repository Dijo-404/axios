"use client";

import { useMemo } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { AccountLayout } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { Activity } from "@/components/merchant/Activity";
import { MerchantCharts } from "@/components/merchant/Charts";
import { DemoWindowBanner, DemoWindowToggle, isDemoWindow } from "@/components/merchant/DemoWindowToggle";
import { useFetched } from "@/components/merchant/hooks";
import { lastClaimSigners } from "@/components/merchant/logic";
import { PriceControls } from "@/components/merchant/PriceControls";
import { PriceHistory } from "@/components/merchant/PriceHistory";
import { AddProduct, ProductList } from "@/components/merchant/Products";
import { ReceiptsTable } from "@/components/merchant/ReceiptsTable";
import { SessionKeys } from "@/components/merchant/SessionKeys";
import { StatCards } from "@/components/merchant/StatCards";
import { KeyLink, Note } from "@/components/merchant/ui";
import { VaultControls } from "@/components/merchant/VaultControls";
import { VoicePanel } from "@/components/voice/VoicePanel";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { fetchPricePoints, fetchReceiptsByProduct, type Merchant, type Product } from "@/lib/accounts";
import { fetchHistory, type HistoryEvent } from "@/lib/events";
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

const H1 = "text-5xl tracking-[-0.04em] sm:text-6xl";
const ALERT = <path d="M8 2.5 14 13H2zM8 6.5v3m0 1.75v.01" />;

export default function MerchantPage() {
  if (!MERCHANT || !PRODUCT) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-10 pb-24 sm:pt-14">
        <h1 className={H1}>Merchant dashboard</h1>
        <p className="mt-4 text-error">Set NEXT_PUBLIC_MERCHANT and NEXT_PUBLIC_PRODUCT (run the setup script).</p>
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
  // One getTransaction per signature (paced, cached in lib/events): keep the limit at 25, debounce, never poll on a timer.
  const history = useFetched<HistoryEvent[]>(
    (partial) => fetchHistory(connection, program, merchant, 25, partial),
    `${merchantKey}|${pointCount}`,
    1000,
  );
  const claimSigners = useMemo(() => lastClaimSigners(history.data ?? []), [history.data]);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 pt-10 pb-24 sm:pt-14">
      <header className="mb-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className={H1}>Merchant dashboard</h1>
          <p className="mt-4 text-[17px] leading-relaxed">Live from devnet. Amounts in tUSDC.</p>
        </div>
        <dl className="flex flex-wrap gap-2">
          {(
            [
              ["Merchant", merchant],
              ["Product", product],
            ] as const
          ).map(([term, key]) => (
            <div
              key={term}
              className="flex items-center gap-2 rounded-full border border-hairline bg-surface py-1.5 pl-3 pr-3.5"
            >
              <dt className="label-mono text-[11px] text-muted">{term}</dt>
              <dd>
                <KeyLink pubkey={key} />
              </dd>
            </div>
          ))}
        </dl>
      </header>

      {!m.loading && !merchantAcc && (
        <Note tint="coral" icon={ALERT}>
          {m.error?.message ?? `Merchant account ${merchant.toBase58()} not found.`}
        </Note>
      )}
      {!p.loading && !productAcc && (
        <Note tint="coral" icon={ALERT}>
          {p.error?.message ?? `Product account ${product.toBase58()} not found.`}
        </Note>
      )}
      {authority && !signer && (
        <Note
          tint="peach"
          icon={
            <>
              <rect x="3" y="7" width="10" height="7" rx="1.5" />
              <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
            </>
          }
        >
          Connect the merchant wallet (<span className="font-mono">{shortKey(authority)}</span>) to use controls.
        </Note>
      )}
      {isDemoWindow(productAcc) && <DemoWindowBanner />}

      <StatCards
        vault={vault}
        reserved={reserved}
        available={available}
        totalPaid={merchantAcc ? big(merchantAcc.totalPaid) : null}
      />

      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <PriceControls
          program={program}
          product={product}
          price={productAcc ? big(productAcc.price) : null}
          trend={points.data?.map((pt) => ({ x: Number(pt.account.ts), y: Number(pt.account.price) / 1e6 }))}
          signer={signer}
        />
        <DemoWindowToggle program={program} product={product} account={productAcc} signer={signer} />
        <VaultControls program={program} merchant={merchant} available={available} signer={signer} />
      </div>
      <section id="delegation" aria-labelledby="delegation-label" className="mt-4 flex flex-col gap-3">
        <h2 id="delegation-label" className="label-mono text-muted">
          Delegation
        </h2>
        <SessionKeys program={program} merchant={merchant} signer={signer} />
      </section>
      <section id="catalogue" aria-labelledby="catalogue-label" className="mt-4 flex flex-col gap-3">
        <h2 id="catalogue-label" className="label-mono text-muted">
          Catalogue
        </h2>
        <AddProduct program={program} merchant={merchant} signer={signer} />
        <ProductList program={program} merchant={merchant} />
      </section>
      <div className="mt-4">
        <VoicePanel />
      </div>

      <div className="mt-4">
        <MerchantCharts
          vault={vault}
          reserved={reserved}
          price={productAcc ? big(productAcc.price) : null}
          graceSecs={merchantAcc ? big(merchantAcc.claimGraceSecs) : null}
          points={points.data}
          receipts={receipts.data}
          history={history.data}
        />
      </div>

      <div className="mt-4 flex flex-col gap-4">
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
      </div>
    </main>
  );
}
