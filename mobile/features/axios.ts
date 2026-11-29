import { PublicKey, Transaction } from '@solana/web3.js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useCallback } from 'react'
import { AppConfig } from '@/constants/app-config'
import {
  decodeMerchant,
  decodeProduct,
  fetchPricePoints,
  fetchProduct,
  fetchReceipts,
  RECEIPT_BUYER_OFFSET,
  RECEIPT_MERCHANT_OFFSET,
  type Merchant,
  type Product,
  type Receipt,
} from '@/lib/accounts'
import { requestTx } from '@/lib/api'
import { fetchSession } from '@/lib/session'
import { base58 } from '@/lib/base58'
import { claimableNow, type PointLike } from '@/lib/rebate'
import { accountKey } from '@/lib/wallet'

export function useProduct(key: PublicKey) {
  const { connection } = useMobileWallet()
  return useQuery({
    queryKey: ['product', key.toBase58()],
    queryFn: () => fetchProduct(connection, key),
  })
}

export type MerchantView = { key: PublicKey; merchant: Merchant; product: Product; vault: bigint }

/** The demo product's merchant (Product.merchant, so no extra config), its product and vault balance. Polls. */
export function useMerchant() {
  const { connection } = useMobileWallet()
  return useQuery({
    queryKey: ['merchant', AppConfig.product.toBase58()],
    refetchInterval: AppConfig.pollMs,
    queryFn: async (): Promise<MerchantView> => {
      const product = await fetchProduct(connection, AppConfig.product)
      if (!product) throw new Error(`Product ${AppConfig.product.toBase58()} not found`)
      const info = await connection.getAccountInfo(product.merchant, 'confirmed')
      if (!info) throw new Error(`Merchant ${product.merchant.toBase58()} not found`)
      const merchant = decodeMerchant(info.data)
      const vault = await connection.getTokenAccountBalance(merchant.vault, 'confirmed')
      return { key: product.merchant, merchant, product, vault: BigInt(vault.value.amount) }
    },
  })
}

/** The connected wallet's PriceSession on the demo merchant (null without one), read through the web app. Polls. */
export function useSession() {
  const { account } = useMobileWallet()
  const key = accountKey(account)?.toBase58()
  return useQuery({
    queryKey: ['session', key],
    enabled: !!key,
    refetchInterval: AppConfig.pollMs,
    queryFn: () => fetchSession(AppConfig.apiBase, key!),
  })
}

/** Every receipt of `merchant`, newest first. Polls. */
export function useMerchantReceipts(merchant: PublicKey | undefined) {
  const { connection } = useMobileWallet()
  return useQuery({
    queryKey: ['merchant-receipts', merchant?.toBase58()],
    enabled: !!merchant,
    refetchInterval: AppConfig.pollMs,
    queryFn: async () =>
      (await fetchReceipts(connection, AppConfig.programId, RECEIPT_MERCHANT_OFFSET, merchant!))
        .map(({ key, receipt }) => ({ key: key.toBase58(), receipt }))
        .sort((a, b) => Number(b.receipt.purchaseTs - a.receipt.purchaseTs)),
  })
}

export type ReceiptView = {
  key: string
  receipt: Receipt
  sku: string
  best: PointLike | null
  /** Claimable right now, in tUSDC base units; 0n when nothing is. */
  amount: bigint
}

/** The buyer's receipts with what each can claim now, newest first. Polls while the app is in the foreground. */
export function useReceipts(owner: PublicKey | undefined) {
  const { connection } = useMobileWallet()
  return useQuery({
    queryKey: ['receipts', owner?.toBase58()],
    enabled: !!owner,
    refetchInterval: AppConfig.pollMs,
    queryFn: async (): Promise<ReceiptView[]> => {
      const list = await fetchReceipts(connection, AppConfig.programId, RECEIPT_BUYER_OFFSET, owner!)
      const products = [...new Set(list.map((r) => r.receipt.product.toBase58()))].map((k) => new PublicKey(k))
      const merchants = [...new Set(list.map((r) => r.receipt.merchant.toBase58()))].map((k) => new PublicKey(k))
      const [infos, points] = await Promise.all([
        connection.getMultipleAccountsInfo([...products, ...merchants], 'confirmed'),
        Promise.all(products.map((p) => fetchPricePoints(connection, AppConfig.programId, p))),
      ])
      const sku = new Map(products.map((p, i) => [p.toBase58(), infos[i] ? decodeProduct(infos[i].data).sku : '?']))
      const pointsOf = new Map(products.map((p, i) => [p.toBase58(), points[i]]))
      const grace = new Map(
        merchants.map((m, i) => {
          const info = infos[products.length + i]
          if (!info) throw new Error(`Merchant ${m.toBase58()} not found`)
          return [m.toBase58(), decodeMerchant(info.data).claimGraceSecs]
        }),
      )
      const now = BigInt(Math.floor(Date.now() / 1000))
      return list
        .map(({ key, receipt }) => {
          const p = receipt.product.toBase58()
          const { best, amount } = claimableNow(receipt, pointsOf.get(p)!, now, grace.get(receipt.merchant.toBase58())!)
          return { key: key.toBase58(), receipt, sku: sku.get(p)!, best, amount }
        })
        .sort((a, b) => Number(b.receipt.purchaseTs - a.receipt.purchaseTs))
    },
  })
}

/** Ask the web app for the transaction at `path` (extra `body` fields go with the account), have the wallet sign and send it over MWA, wait for 'confirmed'. */
export function useServerTx() {
  const { account, connection, signAndSendTransactions } = useMobileWallet()
  const client = useQueryClient()
  return useCallback(
    async (path: string, body?: Record<string, unknown>): Promise<{ signature: string; message: string }> => {
      if (!account) throw new Error('Connect a wallet first')
      const { transaction, message } = await requestTx(
        AppConfig.apiBase,
        path,
        accountKey(account) ?? account.address,
        AppConfig.programId,
        body,
      )
      const { context, value } = await connection.getLatestBlockhashAndContext('confirmed')
      const signature = await signAndSendTransactions<Transaction, Transaction>(transaction, context.slot)
      // The server's blockhash is older than `value`, so this deadline is a little late, never early.
      const confirmed = await connection.confirmTransaction(
        { signature, blockhash: transaction.recentBlockhash!, lastValidBlockHeight: value.lastValidBlockHeight },
        'confirmed',
      )
      if (confirmed.value.err) throw new Error(`Transaction failed on-chain: ${JSON.stringify(confirmed.value.err)}`)
      await client.invalidateQueries()
      return { signature, message }
    },
    [account, connection, signAndSendTransactions, client],
  )
}

export type ProposalView = {
  /** Changes with each proposal (the run's id), so per-proposal UI state can reset on it. */
  key: string
  newPrice: bigint
  /** Rebate cost of the cut when the agent ran, base units. */
  exposure: bigint
  receiptsAffected: number
  rationale: string
  url: string
  title: string | null
}

type RunsReply = {
  ok?: boolean
  error?: string
  runs?: {
    id?: string
    product?: string
    created_at?: string
    action?: string
    url?: string
    extracted?: { title?: string } | null
    decision?: { proposal?: { new_price: number; exposure: number; receipts_affected: number; rationale: string } }
  }[]
}

async function runsOf(res: Response): Promise<NonNullable<RunsReply['runs']>> {
  const body = (await res.json().catch(() => null)) as RunsReply | null
  if (!res.ok || !body?.ok) throw new Error(body?.error || `The server answered ${res.status}`)
  return body.runs ?? []
}

/** The configured product's newest Market Watch proposal (GET /api/agent/runs?action=propose), or null. Polls. */
export function useLatestProposal() {
  const product = AppConfig.product.toBase58()
  return useQuery({
    queryKey: ['proposal', product],
    refetchInterval: AppConfig.pollMs,
    queryFn: async (): Promise<ProposalView | null> => {
      const runs = await runsOf(
        await fetch(`${AppConfig.apiBase}/api/agent/runs?action=propose`, { headers: { Accept: 'application/json' } }),
      )
      // The log holds every product's runs; same filter as web/app/(app)/agent/page.tsx.
      const run = runs.find((r) => r.product === product && r.decision?.proposal)
      const p = run?.decision?.proposal
      if (!run || !p) return null
      return {
        key: run.id ?? `${run.created_at}:${p.new_price}`,
        newPrice: BigInt(p.new_price),
        exposure: BigInt(p.exposure),
        receiptsAffected: p.receipts_affected,
        rationale: p.rationale,
        url: run.url ?? '',
        title: run.extracted?.title || null,
      }
    },
  })
}

/**
 * One Market Watch tick on the server: the wallet signs `axios-run-now:<unix_ts>` (raw UTF-8, no prefix), which
 * /api/agent/run-now checks against Merchant.authority. Returns how many runs ended in each action.
 */
export function useRunMarketWatch() {
  const { account, signMessages } = useMobileWallet()
  const client = useQueryClient()
  return useCallback(async (): Promise<Record<string, number>> => {
    if (!account) throw new Error('Connect a wallet first')
    const message = `axios-run-now:${Math.floor(Date.now() / 1000)}`
    // MWA returns the payload with the 64-byte signature appended.
    const signed = await signMessages(new TextEncoder().encode(message))
    const runs = await runsOf(
      await fetch(`${AppConfig.apiBase}/api/agent/run-now`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ message, signature: base58(signed.slice(-64)) }),
      }),
    )
    await client.invalidateQueries()
    const counts: Record<string, number> = {}
    for (const { action = 'skip' } of runs) counts[action] = (counts[action] ?? 0) + 1
    return counts
  }, [account, signMessages, client])
}
