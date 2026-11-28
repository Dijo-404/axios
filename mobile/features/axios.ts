import { PublicKey, Transaction } from '@solana/web3.js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useCallback } from 'react'
import { AppConfig } from '@/constants/app-config'
import {
  decodeMerchantGraceSecs,
  decodeProduct,
  fetchPricePoints,
  fetchProduct,
  fetchReceiptsByBuyer,
  type Receipt,
} from '@/lib/accounts'
import { requestTx } from '@/lib/api'
import { claimableNow, type PointLike } from '@/lib/rebate'

export function useProduct(key: PublicKey) {
  const { connection } = useMobileWallet()
  return useQuery({
    queryKey: ['product', key.toBase58()],
    queryFn: () => fetchProduct(connection, key),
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
      const list = await fetchReceiptsByBuyer(connection, AppConfig.programId, owner!)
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
          return [m.toBase58(), decodeMerchantGraceSecs(info.data)]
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

/** Ask the web app for the transaction at `path`, have the wallet sign and send it over MWA, wait for 'confirmed'. */
export function useServerTx() {
  const { account, connection, signAndSendTransactions } = useMobileWallet()
  const client = useQueryClient()
  return useCallback(
    async (path: string): Promise<{ signature: string; message: string }> => {
      if (!account) throw new Error('Connect a wallet first')
      const { transaction, message } = await requestTx(AppConfig.apiBase, path, account.address, AppConfig.programId)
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
