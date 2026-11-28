import AsyncStorage from '@react-native-async-storage/async-storage'

export type Role = 'buyer' | 'merchant'

const KEY = 'axios.role'

/** The saved role, or null on first launch (or when storage fails, so the picker shows again). */
export async function loadRole(): Promise<Role | null> {
  const v = await AsyncStorage.getItem(KEY).catch(() => null)
  return v === 'buyer' || v === 'merchant' ? v : null
}

export function saveRole(role: Role): Promise<void> {
  return AsyncStorage.setItem(KEY, role)
}

/**
 * The connected wallet's on-chain role: Merchant.authority is the merchant, every other wallet a buyer. Same rule as
 * web/lib/role.ts homeFor. Compare with Merchant.authority, never with the Merchant PDA (D7). null while unknown.
 */
export function detectRole(wallet: string | null, authority: string | null): Role | null {
  if (!wallet || !authority) return null
  return wallet === authority ? 'merchant' : 'buyer'
}
