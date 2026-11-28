"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import type { ProgramAccount } from "@anchor-lang/core";
import { ReceiptRow } from "@/components/buyer/ReceiptRow";
import { useOnRefetch } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { fetchReceiptsByBuyer, type Receipt } from "@/lib/accounts";

type State = { wallet: string; list: ProgramAccount<Receipt>[] | null; error: string | null };

export default function ReceiptsPage() {
  const program = useProgram();
  const { publicKey } = useWallet();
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
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
      <h1 className="text-2xl font-semibold">My receipts</h1>
      {!wallet ? (
        <p className="mt-4 text-muted">Connect a wallet to see your receipts.</p>
      ) : current?.error && !current.list ? (
        <p className="mt-4 text-red-600">Could not load receipts: {current.error}</p>
      ) : !current?.list ? (
        <p className="mt-4 text-muted">Loading receipts…</p>
      ) : current.list.length === 0 ? (
        <p className="mt-4 text-muted">
          No receipts yet.{" "}
          <Link href="/shop" className="text-sky-600 underline">
            Buy the product
          </Link>
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {current.list.map((r) => (
            <ReceiptRow key={r.publicKey.toBase58()} pubkey={r.publicKey} initial={r.account} />
          ))}
        </ul>
      )}
    </main>
  );
}
