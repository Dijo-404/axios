import { clusterApiUrl, Connection, PublicKey, Transaction } from '@solana/web3.js'
import { z } from 'zod'
import {
  decodeMerchant,
  fetchPricePoints,
  fetchProduct,
  fetchReceipts,
  RECEIPT_BUYER_OFFSET,
} from './accounts.js'
import { claimableNow, maxRebate } from './rebate.js'

export const PROGRAM_ID = new PublicKey('9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT')
export const DEFAULT_PRODUCT = 'EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz' // CAMKIT-01 on devnet

// Anchor discriminators (web/lib/idl/axios.json) and the account each tool pins, by its index in IDL account order.
// buy: buyer, merchant, product, ...; claim: signer, merchant, product, vault, receipt, ...
const EXPECTED = {
  buy: { discriminator: [102, 6, 61, 18, 1, 218, 235, 234], keyIndex: 2, keyName: 'product' },
  claim: { discriminator: [62, 198, 214, 193, 213, 159, 108, 210], keyIndex: 4, keyName: 'receipt' },
} as const
export type Expect = { ix: keyof typeof EXPECTED; key: PublicKey }

export type Ctx = { api: string; connection: Pick<Connection, 'getAccountInfo' | 'getProgramAccounts'> }

export function ctxFromEnv(env = process.env): Ctx {
  return {
    api: (env.AXIOS_API_URL || 'https://axios-xi-seven.vercel.app').replace(/\/+$/, ''),
    connection: new Connection(env.SOLANA_RPC_URL || clusterApiUrl('devnet'), 'confirmed'),
  }
}

/** A base58 Solana address: checked by charset and length, then by web3.js. */
export const address = z
  .string()
  .trim()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, 'expected a base58 Solana address')
  .refine((s) => {
    try {
      return new PublicKey(s).toBase58() === s
    } catch {
      return false
    }
  }, 'not a valid Solana public key')

const BASE = 1_000_000n // tUSDC has 6 decimals
export function tusdc(base: bigint): string {
  const frac = (base % BASE).toString().padStart(6, '0').replace(/0+$/, '')
  return `${base / BASE}${frac ? `.${frac}` : ''} tUSDC`
}

function duration(s: number): string {
  const [n, unit] = s >= 86_400 ? [s / 86_400, 'day'] : s >= 3600 ? [s / 3600, 'hour'] : [s / 60, 'minute']
  const r = Math.round(n * 10) / 10
  return `${r} ${unit}${r === 1 ? '' : 's'}`
}

/**
 * Decode a base64 transaction from the Axios API and refuse it unless the agent's wallet pays the fee and it is
 * exactly one Axios `buy` or `claim` instruction, signed by that wallet, on the product or receipt the agent asked
 * about. The API URL is configurable, so it is not trusted: "Axios program only" would still let it slip in
 * set_claim_delegate, a buy of another product, or a ComputeBudget priority fee that drains the wallet's SOL.
 */
export function validateTx(base64: string, wallet: PublicKey, expect: Expect): Transaction {
  // shortcut: legacy transactions only, which is what web/lib/tx.ts builds; add VersionedTransaction if that changes.
  const tx = Transaction.from(Buffer.from(base64, 'base64'))
  if (!tx.feePayer?.equals(wallet)) throw new Error('Refused: the transaction has another fee payer')
  if (!tx.instructions.length) throw new Error('Refused: the transaction has no instructions')
  for (const ix of tx.instructions) {
    if (!ix.programId.equals(PROGRAM_ID)) {
      throw new Error(`Refused: the transaction calls a foreign program ${ix.programId.toBase58()}`)
    }
  }
  if (tx.instructions.length !== 1) throw new Error('Refused: expected exactly one Axios instruction')
  const [ix] = tx.instructions
  const want = EXPECTED[expect.ix]
  if (ix.data.length < 8 || want.discriminator.some((b, i) => ix.data[i] !== b)) {
    throw new Error(`Refused: the instruction is not an Axios ${expect.ix}`)
  }
  if (!ix.keys[0]?.pubkey.equals(wallet) || !ix.keys[0].isSigner) {
    throw new Error(`Refused: the ${expect.ix} is not signed by the requesting wallet`)
  }
  if (!ix.keys[want.keyIndex]?.pubkey.equals(expect.key)) {
    throw new Error(`Refused: the ${expect.ix} targets another ${want.keyName}`)
  }
  // buy args: nonce u64, expected_price u64, claim_delegate Option<Pubkey>. The site never sets a delegate (D8).
  if (expect.ix === 'buy' && (ix.data.length !== 25 || ix.data[24] !== 0)) {
    throw new Error('Refused: the buy sets a claim delegate')
  }
  if (tx.signatures.some((s) => s.signature)) throw new Error('Refused: the transaction is already signed')
  return tx
}

async function requestTx(ctx: Ctx, path: string, account: PublicKey, expect: Expect) {
  const res = await fetch(`${ctx.api}${path}`, {
    method: 'POST',
    signal: AbortSignal.timeout(30_000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ account: account.toBase58() }),
  })
  const reply = (await res.json().catch(() => null)) as { transaction?: unknown; message?: unknown } | null
  const message = typeof reply?.message === 'string' ? reply.message : ''
  if (!res.ok || typeof reply?.transaction !== 'string') throw new Error(message || `Axios API answered ${res.status}`)
  const tx = validateTx(reply.transaction, account, expect)
  return {
    transaction: reply.transaction,
    encoding: 'base64',
    message,
    feePayer: account.toBase58(),
    programs: [...new Set(tx.instructions.map((ix) => ix.programId.toBase58()))],
    recentBlockhash: tx.recentBlockhash,
    note: 'Unsigned. Sign and send it with your own wallet; Axios never sees keys. The blockhash expires in about a minute.',
  }
}

export async function getGuarantee(ctx: Ctx, product = DEFAULT_PRODUCT) {
  const key = new PublicKey(product)
  const p = await fetchProduct(ctx.connection as Connection, key).catch(() => null)
  if (!p) throw new Error(`No Axios product at ${product}`)
  const points = (await fetchPricePoints(ctx.connection as Connection, PROGRAM_ID, key)).sort((a, b) =>
    a.index < b.index ? -1 : 1,
  )
  const lowest = points.reduce<(typeof points)[number] | null>((m, x) => (!m || x.price < m.price ? x : m), null)
  return {
    product,
    sku: p.sku,
    active: p.active,
    price: tusdc(p.price),
    priceBase: p.price.toString(),
    capPercent: p.capBps / 100,
    maxRebate: tusdc(maxRebate(p.price, p.capBps)),
    protectionWindowSecs: Number(p.windowSecs),
    protectionWindow: duration(Number(p.windowSecs)),
    merchant: p.merchant.toBase58(),
    priceHistory: {
      points: points.length,
      lowest: lowest ? tusdc(lowest.price) : null,
      recent: points.slice(-5).map((x) => ({
        index: Number(x.index),
        price: tusdc(x.price),
        at: new Date(Number(x.ts) * 1000).toISOString(),
        source: x.source,
      })),
    },
  }
}

export function buildBuyTx(ctx: Ctx, buyer: string, product = DEFAULT_PRODUCT) {
  const key = new PublicKey(product)
  return requestTx(ctx, `/api/pay/${key.toBase58()}`, new PublicKey(buyer), { ix: 'buy', key })
}

export function buildClaimTx(ctx: Ctx, receipt: string, signer: string) {
  const key = new PublicKey(receipt)
  return requestTx(ctx, `/api/actions/claim/${key.toBase58()}`, new PublicKey(signer), { ix: 'claim', key })
}

export async function listReceipts(ctx: Ctx, owner: string) {
  const conn = ctx.connection as Connection
  const receipts = await fetchReceipts(conn, PROGRAM_ID, RECEIPT_BUYER_OFFSET, new PublicKey(owner))
  const uniq = (keys: PublicKey[]) => [...new Map(keys.map((k) => [k.toBase58(), k])).values()]
  const points = new Map(
    await Promise.all(
      uniq(receipts.map((r) => r.receipt.product)).map(
        async (k) => [k.toBase58(), await fetchPricePoints(conn, PROGRAM_ID, k)] as const,
      ),
    ),
  )
  const grace = new Map(
    await Promise.all(
      uniq(receipts.map((r) => r.receipt.merchant)).map(async (k) => {
        const info = await conn.getAccountInfo(k, 'confirmed')
        return [k.toBase58(), info ? decodeMerchant(info.data).claimGraceSecs : 0n] as const
      }),
    ),
  )
  const now = BigInt(Math.floor(Date.now() / 1000))
  return receipts.map(({ key, receipt: r }) => {
    const { best, amount } = claimableNow(
      r,
      points.get(r.product.toBase58()) ?? [],
      now,
      grace.get(r.merchant.toBase58()) ?? 0n,
    )
    return {
      receipt: key.toBase58(),
      product: r.product.toBase58(),
      status: r.status,
      pricePaid: tusdc(r.pricePaid),
      maxRebate: tusdc(r.maxRebate),
      paid: tusdc(r.paid),
      reserved: tusdc(r.reserved),
      protectedUntil: new Date(Number(r.deadlineTs) * 1000).toISOString(),
      claimableNow: tusdc(amount),
      bestPointIndex: best ? Number(best.index) : null,
      next: amount > 0n ? 'call build_claim_tx with this receipt' : null,
    }
  })
}

export const EXPLAIN = `Axios is a price-drop guarantee for online purchases, on Solana devnet with test USDC (tUSDC).

How it works:
1. The buyer pays the product price into the merchant's on-chain program. The program records a Receipt and reserves
   a capped rebate (cap % of the price) from the merchant's vault, so the money for the guarantee is already set aside.
2. During the protection window, the store's price (and an agent-attested oracle price for other channels) is written
   on-chain as PricePoints.
3. If a price point falls below what the buyer paid, the buyer (or their opted-in Claim Keeper) claims
   min(paid - lower price, cap) minus what was already paid. The program computes the amount itself; no one can
   claim more than the cap.
4. After the window and a grace period, unused reserve returns to the merchant.

Trust model:
- The program enforces the math, the cap, the window and who may claim. Price points are the trusted input:
  store points come from the merchant, oracle points from Axios's agent under an on-chain AgentPolicy floor.
- This MCP server never holds or asks for private keys or seed phrases. It returns UNSIGNED transactions built by the
  Axios API, after checking that your wallet is the fee payer and the signer, and that the transaction is exactly one
  Axios program (9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT) buy or claim instruction on the product or receipt
  you asked about. Review, then sign with your own wallet.

Tools: get_guarantee -> build_buy_tx -> (sign, send) -> list_receipts -> build_claim_tx when claimable.`
