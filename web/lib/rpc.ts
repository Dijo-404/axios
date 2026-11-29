import { clusterApiUrl } from "@solana/web3.js";

const isLocal = (u: string | undefined) => !!u && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/.test(u);

/**
 * RPC endpoint for server code (API routes, agents). The browser's NEXT_PUBLIC_RPC_URL can be origin-locked
 * (a Helius key restricted to the site's domain), and server requests carry no Origin header, so they would be
 * refused. The server uses SERVER_RPC_URL, else a local validator URL from NEXT_PUBLIC_RPC_URL, else public devnet.
 */
export function serverRpcUrl(): string {
  const pub = process.env.NEXT_PUBLIC_RPC_URL;
  return process.env.SERVER_RPC_URL || (isLocal(pub) ? pub! : clusterApiUrl("devnet"));
}
