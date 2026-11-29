// Phantom answers "Unexpected error" with nothing signed or sent, seen right after switching accounts (29 Nov).
export const WALLET_HICCUP =
  "The wallet couldn't send this, and nothing was signed or sent. Open the wallet, check the connected account, and try again.";

/** The toast text for a wallet error: the wallet's own message, unless it says nothing useful. */
export function walletMessage(raw: string): string {
  return /^unexpected error\.?$/i.test(raw.trim()) ? WALLET_HICCUP : raw;
}
