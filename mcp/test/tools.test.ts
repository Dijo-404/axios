import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { ComputeBudgetProgram, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DISCRIMINATOR, POINT_SIZE, RECEIPT_SIZE } from '../src/accounts.js'
import { DEFAULT_PRODUCT, PROGRAM_ID, validateTx, type Ctx } from '../src/axios.js'
import { createServer } from '../src/server.js'

const key = (n: number) => new PublicKey(Buffer.alloc(32, n))
const BUYER = key(1)
const MERCHANT = key(2)
const PRODUCT = new PublicKey(DEFAULT_PRODUCT)
const RECEIPT = key(4)
const NOW = Math.floor(Date.now() / 1000)

function txB64(feePayer: PublicKey, ixs: TransactionInstruction[]): string {
  const tx = new Transaction({ feePayer, recentBlockhash: key(9).toBase58() })
  for (const ix of ixs) tx.add(ix)
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
}

// An Axios-shaped instruction: signer at account 0, the pinned account at `at`, filler elsewhere.
function axiosIx(disc: number[], signer: PublicKey, at: number, target: PublicKey, args: Buffer) {
  const keys = Array.from({ length: at + 2 }, (_, i) => ({
    pubkey: i === 0 ? signer : i === at ? target : key(20 + i),
    isSigner: i === 0,
    isWritable: false,
  }))
  return new TransactionInstruction({ programId: PROGRAM_ID, keys, data: Buffer.concat([Buffer.from(disc), args]) })
}
const BUY = [102, 6, 61, 18, 1, 218, 235, 234]
const CLAIM = [62, 198, 214, 193, 213, 159, 108, 210]
const buyIx = (o: { signer?: PublicKey; product?: PublicKey; delegate?: boolean } = {}) =>
  axiosIx(BUY, o.signer ?? BUYER, 2, o.product ?? PRODUCT, Buffer.concat([
    Buffer.alloc(16), // nonce, expected_price
    o.delegate ? Buffer.concat([Buffer.from([1]), key(8).toBuffer()]) : Buffer.from([0]),
  ]))
const claimIx = (receipt = RECEIPT) => axiosIx(CLAIM, BUYER, 4, receipt, Buffer.alloc(0))
const foreignIx = new TransactionInstruction({ programId: SystemProgram.programId, keys: [], data: Buffer.from([1]) })
const asBuy = { ix: 'buy', key: PRODUCT } as const

function account(kind: keyof typeof DISCRIMINATOR, size: number, write: (b: Buffer) => void) {
  const b = Buffer.alloc(size)
  Buffer.from(DISCRIMINATOR[kind]).copy(b)
  write(b)
  return b
}

const productData = account('Product', 84, (b) => {
  MERCHANT.toBuffer().copy(b, 8)
  b.write('CAMKIT-01', 40)
  b.writeBigUInt64LE(15_000_000n, 56)
  b.writeUInt16LE(2000, 64)
  b.writeBigInt64LE(600n, 66)
  b.writeUInt8(1, 82)
})
const merchantData = account('Merchant', 160, (b) => b.writeBigInt64LE(3600n, 152))
const point = (index: bigint, price: bigint) =>
  account('PricePoint', POINT_SIZE, (b) => {
    PRODUCT.toBuffer().copy(b, 8)
    b.writeBigUInt64LE(index, 40)
    b.writeBigUInt64LE(price, 48)
    b.writeBigInt64LE(BigInt(NOW - 10), 56)
  })
const receiptData = account('Receipt', RECEIPT_SIZE, (b) => {
  MERCHANT.toBuffer().copy(b, 8)
  PRODUCT.toBuffer().copy(b, 40)
  BUYER.toBuffer().copy(b, 72)
  b.writeBigUInt64LE(20_000_000n, 112) // price paid
  b.writeBigUInt64LE(4_000_000n, 120) // max rebate
  b.writeBigUInt64LE(4_000_000n, 136) // reserved
  b.writeBigInt64LE(BigInt(NOW - 100), 152)
  b.writeBigInt64LE(BigInt(NOW + 500), 160)
})

const connection = {
  getAccountInfo: vi.fn(async (k: PublicKey) => {
    const data = k.equals(PRODUCT) ? productData : k.equals(MERCHANT) ? merchantData : null
    return data && { data, owner: PROGRAM_ID, lamports: 1, executable: false }
  }),
  getProgramAccounts: vi.fn(async (_p: PublicKey, cfg: { filters: { dataSize?: number }[] }) =>
    cfg.filters[0].dataSize === RECEIPT_SIZE
      ? [{ pubkey: RECEIPT, account: { data: receiptData } }]
      : [point(0n, 20_000_000n), point(1n, 17_500_000n)].map((data, i) => ({ pubkey: key(10 + i), account: { data } })),
  ),
} as unknown as Ctx['connection']

let client: Client
const fetchMock = vi.fn()

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock)
  const [a, b] = InMemoryTransport.createLinkedPair()
  await createServer({ api: 'https://axios.test', connection }).connect(a)
  client = new Client({ name: 'test', version: '0' })
  await client.connect(b)
})
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

async function call(name: string, args: Record<string, unknown> = {}) {
  const r = await client.callTool({ name, arguments: args })
  const text = (r.content as { text: string }[])[0].text
  return { isError: r.isError === true, text }
}
const reply = (body: object, status = 200) => fetchMock.mockResolvedValueOnce(Response.json(body, { status }))

describe('validateTx', () => {
  it('accepts one Axios buy or claim paid and signed by the wallet', () => {
    expect(validateTx(txB64(BUYER, [buyIx()]), BUYER, asBuy).instructions).toHaveLength(1)
    expect(validateTx(txB64(BUYER, [claimIx()]), BUYER, { ix: 'claim', key: RECEIPT }).instructions).toHaveLength(1)
  })
  it('rejects a foreign program, including a ComputeBudget priority fee', () => {
    expect(() => validateTx(txB64(BUYER, [buyIx(), foreignIx]), BUYER, asBuy)).toThrow(/foreign program/)
    const fee = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10n ** 12n })
    expect(() => validateTx(txB64(BUYER, [fee, buyIx()]), BUYER, asBuy)).toThrow(/foreign program/)
  })
  it('rejects another fee payer or signer', () => {
    expect(() => validateTx(txB64(key(7), [buyIx()]), BUYER, asBuy)).toThrow(/fee payer/)
    expect(() => validateTx(txB64(BUYER, [buyIx({ signer: key(7) })]), BUYER, asBuy)).toThrow(/not signed by/)
  })
  it('rejects an empty transaction or more than one instruction', () => {
    expect(() => validateTx(txB64(BUYER, []), BUYER, asBuy)).toThrow(/no instructions/)
    expect(() => validateTx(txB64(BUYER, [buyIx(), buyIx()]), BUYER, asBuy)).toThrow(/exactly one/)
  })
  it('rejects another Axios instruction, product, receipt or a claim delegate', () => {
    expect(() => validateTx(txB64(BUYER, [claimIx()]), BUYER, asBuy)).toThrow(/not an Axios buy/)
    expect(() => validateTx(txB64(BUYER, [buyIx({ product: key(5) })]), BUYER, asBuy)).toThrow(/another product/)
    expect(() => validateTx(txB64(BUYER, [buyIx({ delegate: true })]), BUYER, asBuy)).toThrow(/claim delegate/)
    expect(() => validateTx(txB64(BUYER, [claimIx(key(5))]), BUYER, { ix: 'claim', key: RECEIPT })).toThrow(
      /another receipt/,
    )
  })
})

describe('tools', () => {
  it('lists the five tools', async () => {
    expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual(
      ['build_buy_tx', 'build_claim_tx', 'explain_axios', 'get_guarantee', 'list_receipts'],
    )
  })

  it('rejects invalid addresses before any network call', async () => {
    for (const [name, args] of [
      ['build_buy_tx', { buyer: 'not-a-key' }],
      ['build_buy_tx', { buyer: BUYER.toBase58(), product: '0OIl' + 'x'.repeat(40) }],
      ['list_receipts', { owner: 42 }],
      ['build_claim_tx', { receipt: RECEIPT.toBase58() }],
    ] as const) {
      expect((await call(name, args)).isError).toBe(true)
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('get_guarantee reads the product and its price history', async () => {
    const g = JSON.parse((await call('get_guarantee')).text)
    expect(g).toMatchObject({ sku: 'CAMKIT-01', price: '15 tUSDC', capPercent: 20, maxRebate: '3 tUSDC', active: true })
    expect(g.protectionWindow).toBe('10 minutes')
    expect(g.priceHistory).toMatchObject({ points: 2, lowest: '17.5 tUSDC' })
  })

  it('build_buy_tx returns the validated unsigned transaction', async () => {
    const transaction = txB64(BUYER, [buyIx()])
    reply({ transaction, message: 'Buy CAMKIT-01' })
    const r = JSON.parse((await call('build_buy_tx', { buyer: BUYER.toBase58() })).text)
    expect(r).toMatchObject({ transaction, message: 'Buy CAMKIT-01', feePayer: BUYER.toBase58() })
    expect(r.note).toMatch(/never sees keys/)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`https://axios.test/api/pay/${DEFAULT_PRODUCT}`)
    expect(JSON.parse(init.body)).toEqual({ account: BUYER.toBase58() })
  })

  it('build_buy_tx refuses a server transaction for a foreign program or fee payer', async () => {
    reply({ transaction: txB64(BUYER, [foreignIx]) })
    expect((await call('build_buy_tx', { buyer: BUYER.toBase58() })).text).toMatch(/foreign program/)
    reply({ transaction: txB64(key(7), [buyIx()]) })
    expect((await call('build_buy_tx', { buyer: BUYER.toBase58() })).text).toMatch(/fee payer/)
  })

  it('build_claim_tx surfaces the API reason', async () => {
    reply({ message: 'Nothing to claim: no price drop yet' }, 400)
    const r = await call('build_claim_tx', { receipt: RECEIPT.toBase58(), signer: BUYER.toBase58() })
    expect(r).toMatchObject({ isError: true, text: expect.stringMatching(/no price drop yet/) })
    expect(fetchMock.mock.calls[0][0]).toBe(`https://axios.test/api/actions/claim/${RECEIPT.toBase58()}`)
  })

  it('build_claim_tx returns a validated claim on the requested receipt', async () => {
    const transaction = txB64(BUYER, [claimIx()])
    reply({ transaction, message: 'Claim 2.5 tUSDC' })
    const r = await call('build_claim_tx', { receipt: RECEIPT.toBase58(), signer: BUYER.toBase58() })
    expect(r.isError).toBe(false)
    expect(JSON.parse(r.text)).toMatchObject({ transaction, feePayer: BUYER.toBase58() })
    reply({ transaction: txB64(BUYER, [claimIx(key(5))]) })
    expect((await call('build_claim_tx', { receipt: RECEIPT.toBase58(), signer: BUYER.toBase58() })).text).toMatch(
      /another receipt/,
    )
  })

  it('list_receipts computes claimable now from the price points', async () => {
    const [r] = JSON.parse((await call('list_receipts', { owner: BUYER.toBase58() })).text)
    // paid 20, lowest 17.5: gap 2.5 under the 4 cap
    expect(r).toMatchObject({ receipt: RECEIPT.toBase58(), status: 'open', claimableNow: '2.5 tUSDC', bestPointIndex: 1 })
  })

  it('explain_axios states the no-keys trust model', async () => {
    expect((await call('explain_axios')).text).toMatch(/never holds or asks for private keys/)
  })
})
