"use client";

import dynamic from "next/dynamic";

// Client only: rendering it on the server causes a hydration mismatch. Restyled in globals.css (.wallet-adapter-*).
// The placeholder keeps the header from shifting while the adapter UI loads.
export const WalletButton = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  { ssr: false, loading: () => <span aria-hidden className="inline-block h-10 w-36 rounded-full bg-ink/10" /> },
);
