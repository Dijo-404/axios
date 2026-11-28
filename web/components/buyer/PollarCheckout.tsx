"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PollarProvider, usePollar } from "@pollar/react";
import { solanaWalletStandardAdapters } from "@pollar/solana-wallet-standard-adapter";
import { useConnection } from "@solana/wallet-adapter-react";
import { Transaction } from "@solana/web3.js";
import { useToast } from "@/components/shell/Toast";
import { ArrowCircle } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/styles";
import { REFETCH_EVENT } from "@/hooks/useSendTx";
import { txUrl } from "@/lib/explorer";
import { BUTTON_SECONDARY } from "./common";
import { fetchPayTx, pollarBuy } from "./pollarBuy";
import "@pollar/react/styles.css";

// Literal access so Next.js inlines it into the browser bundle.
const KEY = process.env.NEXT_PUBLIC_POLLAR_PUBLISHABLE_KEY;

/** Pollar checkout: the buyer signs in with their own Solana wallet (SIWS), Pollar signs the same `buy` as the QR. */
export default function PollarCheckout({ product }: { product: string }) {
  // Built once, in the browser: the adapter finds no wallets during SSR. No appConfig: the dashboard config stays in charge.
  const [client] = useState(() => ({ apiKey: KEY ?? "", walletAdapters: solanaWalletStandardAdapters() }));
  if (!KEY) return null;
  return (
    <PollarProvider client={client}>
      <PollarPay product={product} />
    </PollarProvider>
  );
}

function PollarPay({ product }: { product: string }) {
  const { isAuthenticated, verified, wallets, openLoginModal, logout, getClient } = usePollar();
  const { connection } = useConnection();
  const { toast } = useToast();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);

  // signSolanaTransaction only works for a wallet the user controls, not a Pollar-managed one.
  const address = wallets.find((w) => w.chain === "SOLANA" && w.custody === "external")?.address;

  useEffect(() => {
    if (!address) return;
    let live = true;
    fetchPayTx(product, address).then(
      (r) => live && setMessage(r.message),
      () => live && setMessage(null),
    );
    return () => {
      live = false;
    };
  }, [product, address]);

  async function pay() {
    if (!isAuthenticated) return openLoginModal();
    if (!address) {
      toast({ kind: "error", text: "This Pollar session has no Solana wallet you control. Sign out and sign in with Phantom." });
      return;
    }
    setBusy(true);
    setSignature(null);
    let sent: string | undefined;
    try {
      sent = await pollarBuy({
        product,
        account: address,
        sign: (tx) => getClient().signSolanaTransaction(tx),
        send: async (signed) => {
          const raw = Uint8Array.from(atob(signed), (c) => c.charCodeAt(0));
          const { lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
          sent = await connection.sendRawTransaction(raw);
          const { value } = await connection.confirmTransaction(
            { signature: sent, blockhash: Transaction.from(raw).recentBlockhash!, lastValidBlockHeight },
            "confirmed",
          );
          if (value.err) throw new Error(`Transaction failed: ${JSON.stringify(value.err)}`);
          return sent;
        },
      });
      setSignature(sent);
      toast({ kind: "success", text: "Confirmed", href: txUrl(sent) });
    } catch (e) {
      toast({ kind: "error", text: e instanceof Error ? e.message : String(e), href: sent && txUrl(sent) });
    } finally {
      if (sent) window.dispatchEvent(new CustomEvent(REFETCH_EVENT, { detail: { signature: sent } }));
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="pay-pollar"
      className="tone-on-light flex flex-col rounded-feature border border-peach bg-peach-tint p-6 sm:p-8"
    >
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-10 place-items-center rounded-full bg-peach text-ink">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-5">
            <rect x="3" y="5.5" width="14" height="10" rx="2.5" />
            <path d="M3 9h14M6.5 12.5h3" strokeLinecap="round" />
          </svg>
        </span>
        <h3 id="pay-pollar" className="font-display text-2xl tracking-[-0.03em]">
          Pollar
        </h3>
      </div>
      <p className="mt-4 text-sm">
        {address && message ? message : "Pay with your own Solana wallet, signed in through Pollar (Sign In With Solana)."}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">
        <button
          type="button"
          className={buttonClass({ variant: "arrow" })}
          disabled={busy || (isAuthenticated && !verified)}
          onClick={pay}
        >
          {busy ? (
            "Waiting for wallet…"
          ) : (
            <>
              <span>Pay with Pollar</span>
              <ArrowCircle />
            </>
          )}
        </button>
        {isAuthenticated && (
          <button type="button" className={BUTTON_SECONDARY} disabled={busy} onClick={logout}>
            Sign out of Pollar
          </button>
        )}
      </div>
      {signature && (
        <p role="status" className="mt-4 text-sm">
          Bought:{" "}
          <a href={txUrl(signature)} target="_blank" rel="noreferrer" className="font-mono text-fg underline">
            {signature.slice(0, 8)}…
          </a>{" "}
          <Link href="/receipts" className="font-medium text-fg underline">
            See your receipt
          </Link>
        </p>
      )}
    </section>
  );
}
