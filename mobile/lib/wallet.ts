import { PublicKey } from '@solana/web3.js'

/**
 * The connected account's address as a PublicKey. Android can kill the app while the wallet is open; the account is
 * then restored from storage with its address as a base58 string, which has no toBase58/equals.
 */
export function accountKey(account: { address: unknown } | null | undefined): PublicKey | null {
  const a = account?.address as unknown
  if (!a) return null
  if (a instanceof PublicKey) return a
  try {
    const v = a as { toBase58?: () => string }
    return new PublicKey(typeof a === 'string' ? a : typeof v.toBase58 === 'function' ? v.toBase58() : String(a))
  } catch {
    return null
  }
}
