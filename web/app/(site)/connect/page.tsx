"use client";

import { useEffect, useState, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion, useSpring } from "motion/react";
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
    <main className="flex flex-1 items-center justify-center px-4 py-16 sm:py-24">
      <TiltCard>
        <Panel as="div" ticks>
          <div className="p-2 sm:p-5">
            <DevnetBadge />
            <h1 className="mt-8 text-5xl tracking-[-0.04em] sm:text-[3.5rem]">Connect a wallet</h1>
            <p className="mt-4 text-[17px] leading-relaxed">
              Buy with a price-drop guarantee, or open the dashboard if this is the merchant&apos;s wallet.
            </p>

            {!wallet ? (
              <Button
                size="lg"
                className="mt-8 w-full"
                disabled={connecting}
                onClick={() => {
                  setRequested(true);
                  setVisible(true);
                }}
              >
                {connecting ? "Connecting…" : "Connect wallet"}
              </Button>
            ) : requested ? (
              <p role="status" className="mt-8 flex items-center gap-3 rounded-input bg-surface-card px-4 py-3.5 text-fg">
                <span aria-hidden className="size-2 animate-pulse rounded-full bg-coral motion-reduce:animate-none" />
                {roleKnown
                  ? `Opening ${home === "/merchant" ? "the merchant dashboard" : "the shop"}…`
                  : "Checking the wallet's role…"}
              </p>
            ) : (
              <>
                <p className="mt-8 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                  <span aria-hidden className="size-2 rounded-full bg-positive" />
                  Connected as <span className="num text-fg">{shortKey(wallet)}</span>
                  {home === "/merchant" && " (merchant authority)"}
                </p>
                <div className="mt-4 grid gap-2.5">
                  {/* The wallet's own home is the primary choice; the other stays one tap away. */}
                  <Button href="/shop" size="lg" variant={home === "/merchant" ? "secondary" : "arrow"} className="w-full">
                    Open shop
                  </Button>
                  <Button href="/merchant" size="lg" variant={home === "/merchant" ? "arrow" : "secondary"} className="w-full">
                    Merchant dashboard
                  </Button>
                </div>
                <Button variant="ghost" size="sm" className="mt-3 -ml-3" onClick={() => void disconnect()}>
                  Use another wallet
                </Button>
              </>
            )}

            <p className="mt-6 border-t border-hairline pt-5 text-center text-sm text-muted">
              or{" "}
              <Link href="/shop" className="text-fg underline">
                pay with Pollar on the shop page
              </Link>
            </p>
          </div>
        </Panel>
      </TiltCard>
    </main>
  );
}

const SPRING = { stiffness: 140, damping: 18, mass: 0.6 };
const MAX_TILT = 5; // degrees at the card's edge

/** Subtle CSS 3D tilt that follows a mouse pointer. Off for touch and under reduced motion. */
function TiltCard({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  const rotateX = useSpring(0, SPRING);
  const rotateY = useSpring(0, SPRING);

  function move(e: PointerEvent<HTMLDivElement>) {
    if (reduce || e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    rotateY.set(((e.clientX - box.left) / box.width - 0.5) * 2 * MAX_TILT);
    rotateX.set(-((e.clientY - box.top) / box.height - 0.5) * 2 * MAX_TILT);
  }
  function leave() {
    rotateX.set(0);
    rotateY.set(0);
  }

  return (
    <div className="w-full max-w-[30rem] [perspective:1200px]" onPointerMove={move} onPointerLeave={leave}>
      <motion.div style={{ rotateX, rotateY }}>{children}</motion.div>
    </div>
  );
}
