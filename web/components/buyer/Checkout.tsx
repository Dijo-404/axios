"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { AccountLayout, getAssociatedTokenAddressSync } from "@solana/spl-token";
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
    <section className="mt-6 rounded-lg border border-border bg-surface p-6">
      {publicKey && (
        <p className="text-sm text-muted">
          Your balance:{" "}
          <span className="font-medium text-foreground tabular-nums">
            {balance.data === null ? (balance.loading ? "…" : "no tUSDC account") : `${formatTusdc(balance.data)} tUSDC`}
          </span>
        </p>
      )}
      {KEEPER && (
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
          Let Claim Keeper claim for me
        </label>
      )}
      <div className="mt-4">
        <TxButton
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
          Buy for {formatTusdc(price)} tUSDC
        </TxButton>
      </div>
      {reason && <p className="mt-2 text-sm text-muted">{reason}</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
      {bought && (
        <p className="mt-2 text-sm">
          Bought.{" "}
          <Link href="/receipts" className="text-sky-600 underline">
            See your receipt
          </Link>
        </p>
      )}
    </section>
  );
}
