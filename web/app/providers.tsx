"use client";

import type { ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import type { Adapter } from "@solana/wallet-adapter-base";
import { clusterApiUrl } from "@solana/web3.js";
import { ToastProvider } from "@/components/shell/Toast";
import "@solana/wallet-adapter-react-ui/styles.css";

// `||` so an empty env value still falls back to devnet.
const endpoint = process.env.NEXT_PUBLIC_RPC_URL || clusterApiUrl("devnet");
// Wallet Standard auto-detects Phantom, Solflare and Backpack (D31).
const wallets: Adapter[] = [];

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ConnectionProvider endpoint={endpoint} config={{ commitment: "confirmed" }}>
        <WalletProvider wallets={wallets} autoConnect>
          <WalletModalProvider>{children}</WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </ToastProvider>
  );
}
