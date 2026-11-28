"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { AccountLayout, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { ArrowCircle } from "@/components/ui/Button";
import { Magnetic } from "@/components/ui/Magnetic";
import { Panel } from "@/components/ui/Panel";
import { buttonClass } from "@/components/ui/styles";
import { useLiveAccount } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import type { Merchant, Product } from "@/lib/accounts";
import { formatTusdc } from "@/lib/format";
import { vaultPda } from "@/lib/pda";
import { maxRebate } from "@/lib/rebate";
import { buildBuy } from "@/lib/tx";
import { isProgramError, KEEPER, MERCHANT, MINT } from "./common";
import { TxButton } from "./TxButton";

const tokenAmount = (data: Buffer) => AccountLayout.decode(data).amount;

export function Checkout({ productKey, product }: { productKey: PublicKey; product: Product }) {
  const program = useProgram();
  const { publicKey } = useWallet();
  const [optIn, setOptIn] = useState(false);
  const [bought, setBought] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const price = BigInt(product.price.toString());
  const rebate = maxRebate(price, product.capBps);

  const ata = useMemo(() => (publicKey && MINT ? getAssociatedTokenAddressSync(MINT, publicKey) : null), [publicKey]);
  const vaultKey = useMemo(() => (MERCHANT ? vaultPda(MERCHANT, program.programId)[0] : null), [program.programId]);
  const balance = useLiveAccount(ata, tokenAmount);
  const vault = useLiveAccount(vaultKey, tokenAmount);
  const merchant = useLiveAccount(MERCHANT, (d) => program.coder.accounts.decode<Merchant>("merchant", d));
  const available = vault.data !== null && merchant.data ? vault.data - BigInt(merchant.data.reserved.toString()) : null;

  // Same order as the issue: wallet, ProductInactive, tUSDC, InsufficientAvailable.
  const reason = !publicKey
    ? "Connect a wallet to buy."
    : !product.active
      ? "This product is not on sale (ProductInactive)."
      : !MINT || !MERCHANT
        ? "NEXT_PUBLIC_MINT or NEXT_PUBLIC_MERCHANT is missing or invalid."
        : balance.loading
          ? "Checking your tUSDC balance…"
          : balance.data === null || balance.data < price
            ? "You need tUSDC (devnet demo token)."
            : vault.loading || merchant.loading
              ? "Checking the merchant vault…"
              : available === null
                ? "Could not read the merchant vault."
                : available < rebate
                  ? "The merchant's vault cannot cover the rebate right now (InsufficientAvailable)."
                  : null;

  return (
    <Panel ticks title="Checkout">
      <dl className="text-sm">
        <Row label="You pay">
          <span className="text-fg">{formatTusdc(price)}</span> tUSDC
        </Row>
        <Row label="Reserved for you on-chain">
          up to <span className="text-fg">{formatTusdc(rebate)}</span> tUSDC
        </Row>
        {publicKey && (
          <Row label="Your balance">
            {balance.data === null ? (
              <span className="font-sans">{balance.loading ? "…" : "no tUSDC account"}</span>
            ) : (
              <>
                <span className="text-fg">{formatTusdc(balance.data)}</span> tUSDC
              </>
            )}
          </Row>
        )}
      </dl>
      {KEEPER && (
        // Constant ink/body text: the fill switches between surface-soft and mint-tint, both light.
        <label className="mt-5 flex cursor-pointer items-start gap-3.5 rounded-input border border-hairline bg-surface-soft p-4 transition-colors duration-200 has-checked:border-mint has-checked:bg-mint-tint">
          <input
            type="checkbox"
            role="switch"
            className="peer sr-only"
            checked={optIn}
            onChange={(e) => setOptIn(e.target.checked)}
          />
          <span
            aria-hidden
            className="relative mt-0.5 h-6 w-10 shrink-0 rounded-full bg-[#6a6a6a] transition-colors duration-200 ease-out-expo peer-checked:bg-positive peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform after:duration-200 after:ease-out-expo peer-checked:after:translate-x-4"
          />
          <span>
            <span className="block font-medium text-ink">Let Claim Keeper claim for me</span>
            <span className="mt-1 block text-sm text-ink/75">
              It claims the rebate when the price drops. The payout still goes only to your wallet.
            </span>
          </span>
        </label>
      )}
      {/* The hit area stays put; only the pill drifts toward the pointer. */}
      <Magnetic strength={6} className="mt-5 w-full">
        <TxButton
          className={buttonClass({ variant: "arrow", size: "lg", className: "w-full" })}
          disabled={reason !== null}
          build={() => {
            if (!publicKey) throw new Error("Connect a wallet first");
            setError(null);
            setBought(false);
            // expectedPrice is the price on screen, so the program's slippage guard rejects a change made after this click.
            return buildBuy({
              program,
              buyer: publicKey,
              product: productKey,
              expectedPrice: price,
              claimDelegate: optIn ? KEEPER : null,
            });
          }}
          onDone={() => setBought(true)}
          onError={(e) =>
            setError(isProgramError(e, "PriceChanged") ? "The price changed. Check the new price and buy again." : null)
          }
        >
          <span>Buy for {formatTusdc(price)} tUSDC</span>
          <ArrowCircle size="lg" />
        </TxButton>
      </Magnetic>
      {reason && (
        <p className="mt-3 flex items-start gap-2 text-sm text-muted">
          <InfoIcon />
          {reason}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-error">
          <InfoIcon />
          {error}
        </p>
      )}
      {bought && (
        <p role="status" className="mt-4 rounded-input border border-mint bg-mint-tint px-4 py-3 text-sm text-ink">
          Bought. Your rebate is reserved on-chain.{" "}
          <Link href="/receipts" className="font-medium underline">
            See your receipt
          </Link>
        </p>
      )}
    </Panel>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-hairline py-3 first:pt-0">
      <dt className="text-muted">{label}</dt>
      <dd className="num text-right text-muted">{children}</dd>
    </div>
  );
}

function InfoIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="mt-0.5 size-4 shrink-0">
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 7.25V11M8 5v.01" strokeLinecap="round" />
    </svg>
  );
}
