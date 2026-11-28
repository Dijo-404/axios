"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PollarProvider, usePollar } from "@pollar/react";
import { solanaWalletStandardAdapters } from "@pollar/solana-wallet-standard-adapter";
import { useConnection } from "@solana/wallet-adapter-react";
import { Transaction } from "@solana/web3.js";
import { useToast } from "@/components/shell/Toast";
import { REFETCH_EVENT } from "@/hooks/useSendTx";
import { txUrl } from "@/lib/explorer";
import { BUTTON, BUTTON_SECONDARY } from "./common";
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
    <section className="mt-6 rounded-lg border border-border bg-surface p-6">
      <p className="text-sm text-muted">
        {address && message ? message : "Pay with your own Solana wallet, signed in through Pollar (Sign In With Solana)."}
      </p>
      <div className="mt-4 flex items-center gap-2">
        <button type="button" className={BUTTON} disabled={busy || (isAuthenticated && !verified)} onClick={pay}>
          {busy ? "Waiting for wallet…" : "Pay with Pollar"}
        </button>
        {isAuthenticated && (
          <button type="button" className={BUTTON_SECONDARY} disabled={busy} onClick={logout}>
            Sign out of Pollar
          </button>
        )}
      </div>
      {signature && (
        <p className="mt-2 text-sm">
          Bought:{" "}
          <a href={txUrl(signature)} target="_blank" rel="noreferrer" className="font-mono text-sky-600 underline">
            {signature.slice(0, 8)}…
          </a>{" "}
          <Link href="/receipts" className="text-sky-600 underline">
            See your receipt
          </Link>
        </p>
      )}
    </section>
  );
}
