import { clusterApiUrl, PublicKey } from '@solana/web3.js'

// EXPO_PUBLIC_* values are inlined at build time; written out in full so Expo can find them.
const apiBase = (process.env.EXPO_PUBLIC_AXIOS_API_URL || 'https://axios-xi-seven.vercel.app').replace(/\/+$/, '')

export const AppConfig = {
  name: 'Axios',
  /** The deployed web app: its /api/pay and /api/actions/claim routes build every transaction. */
  apiBase,
  rpc: process.env.EXPO_PUBLIC_RPC_URL || clusterApiUrl('devnet'),
  /** Read-only, for the Seeker badge: Seeker Genesis Tokens exist only on mainnet. Ships in the APK, so no paid key. */
  mainnetRpc: process.env.EXPO_PUBLIC_MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com',
  chain: 'solana:devnet',
  /** Same as web/lib/idl/axios.json `address` (checked in accounts.test.ts). */
  programId: new PublicKey('9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT'),
  /** CAMKIT-01, the demo product. */
  product: new PublicKey(process.env.EXPO_PUBLIC_PRODUCT || 'EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz'),
  pollMs: 25_000,
} as const
