import type { PublicKey } from "@solana/web3.js";

// Literal access so Next.js inlines it into the browser bundle.
const rpc = process.env.NEXT_PUBLIC_RPC_URL;
const query =
  rpc && /localhost|127\.0\.0\.1/.test(rpc)
    ? `cluster=custom&customUrl=${encodeURIComponent(rpc)}`
    : "cluster=devnet";

export function txUrl(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?${query}`;
}

export function addressUrl(addr: PublicKey | string): string {
  return `https://explorer.solana.com/address/${addr.toString()}?${query}`;
}
