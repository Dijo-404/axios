"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import type { ProgramAccount } from "@anchor-lang/core";
import { ReceiptRow } from "@/components/buyer/ReceiptRow";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { useOnRefetch } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { fetchReceiptsByBuyer, type Receipt } from "@/lib/accounts";

type State = { wallet: string; list: ProgramAccount<Receipt>[] | null; error: string | null };

export default function ReceiptsPage() {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const wallet = publicKey?.toBase58() ?? null;
  const [state, setState] = useState<State | null>(null);

  const load = useCallback(() => {
    if (!publicKey) return;
    const key = publicKey.toBase58();
    fetchReceiptsByBuyer(program, publicKey).then(
      (list) => {
        // Newest first.
        list.sort((a, b) => b.account.purchaseTs.cmp(a.account.purchaseTs));
        setState({ wallet: key, list, error: null });
      },
      (e) => setState((s) => ({ wallet: key, list: s?.wallet === key ? s.list : null, error: String(e) })),
    );
  }, [program, publicKey]);

  useEffect(load, [load]);
  useOnRefetch(load);

  // Ignore a result that belongs to a previously connected wallet.
  const current = state?.wallet === wallet ? state : null;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-10 pb-24 sm:pt-14">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 border-b border-hairline pb-8">
        <div>
          <h1 className="text-5xl tracking-[-0.04em] sm:text-6xl">My receipts</h1>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed">
            Each purchase reserves a rebate on-chain. When the price drops inside the window, claim the difference here.
          </p>
        </div>
        {current?.list && current.list.length > 0 && (
          <p className="text-sm text-muted">
            <span className="num text-fg">{current.list.length}</span> {current.list.length === 1 ? "receipt" : "receipts"}
          </p>
        )}
      </header>

      {!wallet ? (
        <Notice title="Connect a wallet to see your receipts.">
          <Button size="lg" className="mt-7" onClick={() => setVisible(true)}>
            Connect wallet
          </Button>
        </Notice>
      ) : current?.error && !current.list ? (
        <p role="alert" className="mt-8 text-error">
          Could not load receipts: {current.error}
        </p>
      ) : !current?.list ? (
        <div role="status" className="mt-8 flex flex-col gap-5">
          <span className="sr-only">Loading receipts…</span>
          {[0, 1].map((i) => (
            <ReceiptSkeleton key={i} />
          ))}
        </div>
      ) : current.list.length === 0 ? (
        <Notice title="No receipts yet.">
          <p className="mt-3 text-body">Buy the product and its receipt shows up here, with the rebate reserved.</p>
          <Button href="/shop" variant="arrow" size="lg" className="mt-7">
            Buy the product
          </Button>
        </Notice>
      ) : (
        <ul className="mt-8 flex flex-col gap-5">
          {current.list.map((r) => (
            <ReceiptRow key={r.publicKey.toBase58()} pubkey={r.publicKey} initial={r.account} />
          ))}
        </ul>
      )}
    </main>
  );
}

/** The shape of a ReceiptRow, so the list does not jump when it loads. */
function ReceiptSkeleton() {
  return (
    <div aria-hidden className="card overflow-hidden rounded-card">
      <div className="flex items-center gap-3 border-b border-hairline px-5 py-4 sm:px-6">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-6 w-16 rounded-full" />
        <Skeleton className="ml-auto h-4 w-28" />
      </div>
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i}>
                <Skeleton className="h-4 w-16" />
                <Skeleton className="mt-2 h-7 w-20" />
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-6 border-t border-hairline pt-5">
            <Skeleton className="size-32 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-3">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="hidden h-40 w-44 md:block" />
          </div>
        </div>
        <Skeleton className="h-48 rounded-media lg:h-auto" />
      </div>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel as="div" ticks className="mx-auto mt-14 w-full max-w-md text-center">
      <div className="px-2 py-6 sm:px-6">
        <span aria-hidden className="mx-auto grid size-12 place-items-center rounded-full bg-coral-tint text-coral-oxide">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
            <path d="M5 2.75h10v14.5l-2.5-1.5-2.5 1.5-2.5-1.5L5 17.25z" strokeLinejoin="round" />
            <path d="M8 7h4M8 10h4" strokeLinecap="round" />
          </svg>
        </span>
        <h2 className="mt-5 text-2xl">{title}</h2>
        {children}
      </div>
    </Panel>
  );
}
