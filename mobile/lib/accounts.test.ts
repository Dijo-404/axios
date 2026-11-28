import { PublicKey } from '@solana/web3.js'
import idl from '../../web/lib/idl/axios.json'
import { AppConfig } from '../constants/app-config'
import {
  DISCRIMINATOR,
  POINT_PRODUCT_OFFSET,
  POINT_SIZE,
  RECEIPT_BUYER_OFFSET,
  RECEIPT_MERCHANT_OFFSET,
  RECEIPT_SIZE,
  decodeMerchant,
  decodePricePoint,
  decodeProduct,
  decodeReceipt,
} from './accounts'

type Field = { name: string; type: unknown }
const SIZES: Record<string, number> = { pubkey: 32, u64: 8, i64: 8, u16: 2, u8: 1, bool: 1 }

// Borsh offsets straight from the IDL; fieldless enums are 1 byte.
function layout(name: string): Record<string, number> & { size: number } {
  const def = idl.types.find((t) => t.name === name)!.type as { fields: Field[] }
  const out: Record<string, number> = {}
  let at = 8
  for (const f of def.fields) {
    out[f.name] = at
    const t = f.type as string | { array: [string, number] } | { defined: unknown }
    at += typeof t === 'string' ? SIZES[t] : 'array' in t ? SIZES[t.array[0]] * t.array[1] : 1
  }
  return Object.assign(out, { size: at })
}

const key = (n: number) => new PublicKey(new Uint8Array(32).fill(n))

/** An account buffer with `values` written at the IDL's offsets. */
function account(name: keyof typeof DISCRIMINATOR, values: Record<string, PublicKey | bigint | number | number[]>) {
  const l = layout(name)
  const buf = new Uint8Array(l.size)
  const view = new DataView(buf.buffer)
  buf.set(DISCRIMINATOR[name])
  for (const [field, v] of Object.entries(values)) {
    const at = l[field]
    if (v instanceof PublicKey) buf.set(v.toBytes(), at)
    else if (Array.isArray(v)) buf.set(v, at)
    else if (typeof v === 'bigint') view.setBigInt64(at, v, true)
    else view.setUint8(at, v)
  }
  return { buf, view, l }
}

test('discriminators, sizes, filter offsets and program id match the IDL', () => {
  for (const [name, disc] of Object.entries(DISCRIMINATOR)) {
    expect(idl.accounts.find((a) => a.name === name)?.discriminator).toEqual(disc)
  }
  expect(layout('Receipt').size).toBe(RECEIPT_SIZE)
  expect(layout('PricePoint').size).toBe(POINT_SIZE)
  expect(layout('Receipt').buyer).toBe(RECEIPT_BUYER_OFFSET)
  expect(layout('Receipt').merchant).toBe(RECEIPT_MERCHANT_OFFSET)
  expect(layout('PricePoint').product).toBe(POINT_PRODUCT_OFFSET)
  expect(AppConfig.programId.toBase58()).toBe(idl.address)
})

test('decodes a Product', () => {
  const sku = [...'CAMKIT-01'].map((c) => c.charCodeAt(0))
  const { buf, view, l } = account('Product', { merchant: key(1), sku, price: 20_000_000n, active: 1 })
  view.setUint16(l.cap_bps, 2000, true)
  view.setBigInt64(l.window_secs, 300n, true)
  expect(decodeProduct(buf)).toEqual({
    merchant: key(1),
    sku: 'CAMKIT-01',
    price: 20_000_000n,
    capBps: 2000,
    windowSecs: 300n,
    active: true,
  })
})

test('decodes a Receipt, including negative i64 and the status enum', () => {
  const { buf } = account('Receipt', {
    merchant: key(1),
    product: key(2),
    buyer: key(3),
    price_paid: 20_000_000n,
    max_rebate: 4_000_000n,
    paid: 1_000_000n,
    reserved: 3_000_000n,
    first_point: 7n,
    purchase_ts: -5n,
    deadline_ts: 1_800_000_000n,
    status: 1,
  })
  expect(decodeReceipt(buf)).toEqual({
    merchant: key(1),
    product: key(2),
    buyer: key(3),
    pricePaid: 20_000_000n,
    maxRebate: 4_000_000n,
    paid: 1_000_000n,
    reserved: 3_000_000n,
    firstPoint: 7n,
    purchaseTs: -5n,
    deadlineTs: 1_800_000_000n,
    status: 'settled',
  })
})

test('decodes a Merchant', () => {
  const { buf } = account('Merchant', {
    authority: key(1),
    mint: key(2),
    vault: key(3),
    proceeds: key(4),
    reserved: 4_000_000n,
    total_paid: 12_500_000n,
    claim_grace_secs: 86_400n,
    bump: 255,
    vault_bump: 254,
  })
  expect(decodeMerchant(buf)).toEqual({
    authority: key(1),
    mint: key(2),
    vault: key(3),
    proceeds: key(4),
    reserved: 4_000_000n,
    totalPaid: 12_500_000n,
    claimGraceSecs: 86_400n,
  })
  expect(() => decodeMerchant(account('Product', {}).buf)).toThrow('Not an Axios Merchant account')
})

test('decodes a PricePoint', () => {
  const { buf } = account('PricePoint', {
    product: key(2),
    index: 3n,
    price: 16_000_000n,
    ts: 1_700_000_000n,
    source: 1,
  })
  expect(decodePricePoint(buf)).toEqual({
    product: key(2),
    index: 3n,
    price: 16_000_000n,
    ts: 1_700_000_000n,
    source: 'oracle',
  })
})

test('rejects another account type and unknown enum values', () => {
  const { buf } = account('Receipt', {})
  expect(() => decodeProduct(buf)).toThrow('Not an Axios Product account')
  buf[layout('Receipt').status] = 9
  expect(() => decodeReceipt(buf)).toThrow('Unknown enum variant 9')
})
