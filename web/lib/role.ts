/**
 * Where /connect sends a wallet: the on-chain Merchant.authority goes to the dashboard, every other wallet to the shop.
 * Compare with Merchant.authority, never with the Merchant PDA (D7). A null authority (not loaded, missing) means shop.
 */
export function homeFor(wallet: string, merchantAuthority: string | null): "/merchant" | "/shop" {
  return merchantAuthority !== null && wallet === merchantAuthority ? "/merchant" : "/shop";
}
