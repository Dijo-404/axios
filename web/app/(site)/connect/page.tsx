"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { MERCHANT } from "@/components/buyer/common";
import { DevnetBadge } from "@/components/shell/Brand";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { Tilt } from "@/components/ui/Tilt";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import type { Merchant } from "@/lib/accounts";
import { shortKey } from "@/lib/format";
import { homeFor } from "@/lib/role";

type Role = "buyer" | "merchant";

const ROLES: { role: Role; path: "/shop" | "/merchant"; title: string; body: string }[] = [
  { role: "buyer", path: "/shop", title: "I'm buying", body: "Shop with a price-drop guarantee: buy, track receipts, claim the difference." },
  { role: "merchant", path: "/merchant", title: "I'm the merchant", body: "Set prices, fund the rebate vault, run Market Watch and approve its proposals." },
];

/**
 * Pick a role, connect, continue. The connected wallet's on-chain role is pre-selected (Merchant.authority -> merchant),
 * but either can be chosen: the program still decides what a wallet may sign, so a non-authority merchant view is read-only.
 */
export default function ConnectPage() {
  const program = useProgram();
  const router = useRouter();
  const { publicKey, connecting, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const merchant = useLiveAccount(MERCHANT, (d) => program.coder.accounts.decode<Merchant>("merchant", d));
  const [choice, setChoice] = useState<Role | null>(null);
  // Set when Continue starts a connect: once the wallet is in, go to the chosen page.
  const [requested, setRequested] = useState(false);

  const wallet = publicKey?.toBase58() ?? null;
  const authority = merchant.data?.authority.toBase58() ?? null;
  const detected: Role = wallet && homeFor(wallet, authority) === "/merchant" ? "merchant" : "buyer";
  const role = choice ?? detected;
  const target = ROLES.find((r) => r.role === role)!.path;
  const roleKnown = !merchant.loading;
  const readOnly = role === "merchant" && wallet !== null && roleKnown && detected !== "merchant";

  useEffect(() => {
    if (requested && wallet && roleKnown) router.replace(target);
  }, [requested, wallet, roleKnown, target, router]);

  function proceed() {
    if (wallet) return router.push(target);
    setRequested(true);
    setVisible(true);
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16 sm:py-24">
      <Tilt max={5} className="w-full max-w-[34rem]">
        <Panel as="div" ticks>
          <div className="p-2 sm:p-5">
            <DevnetBadge />
            <h1 className="mt-8 font-display text-5xl tracking-[-0.04em] sm:text-[3.5rem]">Choose your role</h1>
            <p className="mt-4 text-[17px] leading-relaxed">
              Connect a wallet as a buyer or as the store&apos;s merchant. Your wallet still decides what you can sign.
            </p>

            <div role="radiogroup" aria-label="Role" className="mt-8 grid gap-3">
              {ROLES.map((r) => {
                const on = r.role === role;
                return (
                  <button
                    key={r.role}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setChoice(r.role)}
                    className={`flex items-start gap-4 rounded-card border p-4 text-left transition-colors ${
                      on ? "border-ink bg-ink text-white" : "border-hairline-strong bg-card text-fg hover:border-ink/40"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`mt-1 grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-coral" : "border-ink/40"}`}
                    >
                      {on && <span className="size-2.5 rounded-full bg-coral" />}
                    </span>
                    <span>
                      <span className="block text-lg font-medium">
                        {r.title}
                        {wallet && roleKnown && r.role === detected && (
                          <span className={`ml-2 align-middle font-mono text-[11px] uppercase tracking-[0.08em] ${on ? "text-white/70" : "text-muted"}`}>
                            this wallet
                          </span>
                        )}
                      </span>
                      <span className={`mt-1 block text-sm leading-relaxed ${on ? "text-white/80" : "text-muted"}`}>{r.body}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {readOnly && (
              <p role="status" className="mt-3 rounded-input bg-surface-card px-4 py-3 text-sm text-fg">
                This wallet isn&apos;t the merchant ({authority ? shortKey(authority) : "…"}). The dashboard opens read-only; connect
                the merchant wallet to set prices or approve.
              </p>
            )}

            {wallet && (
              <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                <span aria-hidden className="size-2 rounded-full bg-positive" />
                Connected as <span className="num text-fg">{shortKey(wallet)}</span>
              </p>
            )}

            <Button
              variant="arrow"
              size="lg"
              className="mt-5 w-full"
              disabled={connecting || (requested && !!wallet)}
              onClick={proceed}
            >
              {connecting
                ? "Connecting…"
                : requested && wallet
                  ? `Opening ${role === "merchant" ? "the dashboard" : "the shop"}…`
                  : wallet
                    ? `Continue to ${role === "merchant" ? "the dashboard" : "the shop"}`
                    : "Connect wallet & continue"}
            </Button>
            {wallet && (
              <Button variant="ghost" size="sm" className="mt-3 -ml-3" onClick={() => void disconnect()}>
                Use another wallet
              </Button>
            )}

            <p className="mt-6 border-t border-hairline pt-5 text-center text-sm text-muted">
              or{" "}
              <Link href="/shop" className="text-fg underline">
                pay with Pollar on the shop page
              </Link>
            </p>
          </div>
        </Panel>
      </Tilt>
    </main>
  );
}
