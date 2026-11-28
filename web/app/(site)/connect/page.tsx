"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { MERCHANT } from "@/components/buyer/common";
import { DevnetBadge } from "@/components/shell/Brand";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import type { Merchant } from "@/lib/accounts";
import { shortKey } from "@/lib/format";
import { homeFor } from "@/lib/role";

/** Connect a wallet, then go to /merchant (Merchant.authority) or /shop. Already connected: offer both. */
export default function ConnectPage() {
  const program = useProgram();
  const router = useRouter();
  const { publicKey, connecting, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const merchant = useLiveAccount(MERCHANT, (d) => program.coder.accounts.decode<Merchant>("merchant", d));
  // Only a connect started on this page redirects; an autoConnect-ed wallet gets the two choices instead.
  const [requested, setRequested] = useState(false);

  const wallet = publicKey?.toBase58() ?? null;
  const home = wallet ? homeFor(wallet, merchant.data?.authority.toBase58() ?? null) : null;
  const roleKnown = !merchant.loading;

  useEffect(() => {
    if (requested && home && roleKnown) router.replace(home);
  }, [requested, home, roleKnown, router]);

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <Panel as="div" ticks className="w-full max-w-md p-7 sm:p-9">
        <DevnetBadge />
        <h1 className="mt-5 text-3xl font-light text-fg sm:text-4xl">Connect a wallet</h1>
        <p className="mt-3 text-muted">
          Phantom, Solflare or Backpack on Solana devnet. The merchant&apos;s wallet opens the dashboard; any other
          wallet opens the shop.
        </p>

        {!wallet ? (
          <Button
            size="lg"
            className="mt-7 w-full"
            disabled={connecting}
            onClick={() => {
              setRequested(true);
              setVisible(true);
            }}
          >
            {connecting ? "Connecting…" : "Connect wallet"}
          </Button>
        ) : requested ? (
          <p role="status" className="mt-7 text-fg">
            {roleKnown ? `Opening ${home === "/merchant" ? "the merchant dashboard" : "the shop"}…` : "Checking the wallet's role…"}
          </p>
        ) : (
          <>
            <p className="mt-7 text-sm text-muted">
              Connected as <span className="num text-fg">{shortKey(wallet)}</span>
              {home === "/merchant" && " (merchant authority)"}
            </p>
            <div className="mt-3 grid gap-2">
              <Button href="/shop" size="lg" variant={home === "/shop" ? "arrow" : "outline"}>
                Open shop
              </Button>
              <Button href="/merchant" size="lg" variant={home === "/merchant" ? "arrow" : "outline"}>
                Merchant dashboard
              </Button>
            </div>
            <Button variant="ghost" size="sm" className="mt-3" onClick={() => void disconnect()}>
              Use another wallet
            </Button>
          </>
        )}

        <p className="mt-7 border-t border-hairline pt-5 text-sm text-muted">
          Prefer Pollar? The shop has a Pay with Pollar button: sign in with your Solana wallet through Pollar and pay
          from there.
        </p>
      </Panel>
    </main>
  );
}
