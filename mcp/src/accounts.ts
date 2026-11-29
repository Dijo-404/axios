import { Connection, PublicKey } from '@solana/web3.js'
import type { PointLike, ReceiptLike } from './rebate.js'

// Minimal borsh decoders for the Axios accounts in web/lib/idl/axios.json: an 8-byte discriminator, then the
// fields in IDL order, little-endian, no padding. accounts.test.ts recomputes every offset from the IDL.
export const DISCRIMINATOR = {
  Merchant: [71, 235, 30, 40, 231, 21, 32, 64],
  Product: [102, 76, 55, 251, 38, 73, 224, 229],
  PricePoint: [238, 51, 18, 156, 55, 41, 14, 249],
  Receipt: [39, 154, 73, 106, 80, 102, 145, 153],
} as const
type Kind = keyof typeof DISCRIMINATOR

export const RECEIPT_SIZE = 202
export const POINT_SIZE = 130
export const RECEIPT_MERCHANT_OFFSET = 8
export const RECEIPT_BUYER_OFFSET = 72
export const POINT_PRODUCT_OFFSET = 8

const TWO_32 = 2n ** 32n
const TWO_63 = 2n ** 63n
const TWO_64 = 2n ** 64n

// DataView's 32-bit getters only: they are the ones every Hermes version has.
// ArrayBufferView, so web3.js's Buffer passes as is.
function reader(raw: ArrayBufferView, kind: Kind) {
  const data = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
  const disc = DISCRIMINATOR[kind]
  if (data.length < 8 || disc.some((b, i) => data[i] !== b)) throw new Error(`Not an Axios ${kind} account`)
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const u64 = (o: number) => BigInt(view.getUint32(o, true)) + BigInt(view.getUint32(o + 4, true)) * TWO_32
  return {
    key: (o: number) => new PublicKey(data.subarray(o, o + 32)),
    u64,
    i64: (o: number) => {
      const v = u64(o)
      return v >= TWO_63 ? v - TWO_64 : v
    },
    u16: (o: number) => view.getUint16(o, true),
    u8: (o: number) => view.getUint8(o),
    bytes: (o: number, n: number) => data.subarray(o, o + n),
  }
}

export type Product = {
  merchant: PublicKey
  sku: string
  price: bigint
  capBps: number
  windowSecs: bigint
  active: boolean
}

export type Merchant = {
  authority: PublicKey
  mint: PublicKey
  vault: PublicKey
  proceeds: PublicKey
  reserved: bigint
  totalPaid: bigint
  claimGraceSecs: bigint
}

export type Receipt = ReceiptLike & { merchant: PublicKey; product: PublicKey; buyer: PublicKey }
export type PricePoint = PointLike & { product: PublicKey }

const STATUS = ['open', 'settled', 'expired'] as const
const SOURCE = ['store', 'oracle'] as const

function variant<T>(names: readonly T[], i: number): T {
  if (i >= names.length) throw new Error(`Unknown enum variant ${i}`)
  return names[i]
}

export function decodeProduct(data: ArrayBufferView): Product {
  const r = reader(data, 'Product')
  const sku = r.bytes(40, 16)
  const end = sku.indexOf(0)
  return {
    merchant: r.key(8),
    sku: String.fromCharCode(...sku.subarray(0, end === -1 ? 16 : end)),
    price: r.u64(56),
    capBps: r.u16(64),
    windowSecs: r.i64(66),
    active: r.u8(82) === 1,
  }
}

export function decodeMerchant(data: ArrayBufferView): Merchant {
  const r = reader(data, 'Merchant')
  return {
    authority: r.key(8),
    mint: r.key(40),
    vault: r.key(72),
    proceeds: r.key(104),
    reserved: r.u64(136),
    totalPaid: r.u64(144),
    claimGraceSecs: r.i64(152),
  }
}

export function decodeReceipt(data: ArrayBufferView): Receipt {
  const r = reader(data, 'Receipt')
  return {
    merchant: r.key(8),
    product: r.key(40),
    buyer: r.key(72),
    pricePaid: r.u64(112),
    maxRebate: r.u64(120),
    paid: r.u64(128),
    reserved: r.u64(136),
    firstPoint: r.u64(144),
    purchaseTs: r.i64(152),
    deadlineTs: r.i64(160),
    status: variant(STATUS, r.u8(168)),
  }
}

export function decodePricePoint(data: ArrayBufferView): PricePoint {
  const r = reader(data, 'PricePoint')
  return { product: r.key(8), index: r.u64(40), price: r.u64(48), ts: r.i64(56), source: variant(SOURCE, r.u8(64)) }
}

export async function fetchProduct(connection: Connection, key: PublicKey): Promise<Product | null> {
  const info = await connection.getAccountInfo(key, 'confirmed')
  return info ? decodeProduct(info.data) : null
}

/** Every Receipt whose key at `offset` (RECEIPT_BUYER_OFFSET or RECEIPT_MERCHANT_OFFSET) is `key`. */
export async function fetchReceipts(connection: Connection, programId: PublicKey, offset: number, key: PublicKey) {
  const accounts = await connection.getProgramAccounts(programId, {
    commitment: 'confirmed',
    filters: [{ dataSize: RECEIPT_SIZE }, { memcmp: { offset, bytes: key.toBase58() } }],
  })
  return accounts.map((a) => ({ key: a.pubkey, receipt: decodeReceipt(a.account.data) }))
}

export async function fetchPricePoints(connection: Connection, programId: PublicKey, product: PublicKey) {
  const accounts = await connection.getProgramAccounts(programId, {
    commitment: 'confirmed',
    filters: [{ dataSize: POINT_SIZE }, { memcmp: { offset: POINT_PRODUCT_OFFSET, bytes: product.toBase58() } }],
  })
  return accounts.map((a) => decodePricePoint(a.account.data))
}
