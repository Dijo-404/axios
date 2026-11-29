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

function txB64(feePayer: PublicKey, programs: PublicKey[]): string {
  const tx = new Transaction({ feePayer, recentBlockhash: key(9).toBase58() })
  for (const programId of programs) tx.add(new TransactionInstruction({ programId, keys: [], data: Buffer.from([1]) }))
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
}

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
  it('accepts Axios + ComputeBudget instructions paid by the wallet', () => {
    const tx = validateTx(txB64(BUYER, [ComputeBudgetProgram.programId, PROGRAM_ID]), BUYER)
    expect(tx.instructions).toHaveLength(2)
  })
  it('rejects a foreign program', () => {
    expect(() => validateTx(txB64(BUYER, [PROGRAM_ID, SystemProgram.programId]), BUYER)).toThrow(/foreign program/)
  })
  it('rejects another fee payer', () => {
    expect(() => validateTx(txB64(key(7), [PROGRAM_ID]), BUYER)).toThrow(/fee payer/)
  })
  it('rejects an empty transaction', () => {
    expect(() => validateTx(txB64(BUYER, []), BUYER)).toThrow(/no instructions/)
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
    const transaction = txB64(BUYER, [PROGRAM_ID])
    reply({ transaction, message: 'Buy CAMKIT-01' })
    const r = JSON.parse((await call('build_buy_tx', { buyer: BUYER.toBase58() })).text)
    expect(r).toMatchObject({ transaction, message: 'Buy CAMKIT-01', feePayer: BUYER.toBase58() })
    expect(r.note).toMatch(/never sees keys/)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`https://axios.test/api/pay/${DEFAULT_PRODUCT}`)
    expect(JSON.parse(init.body)).toEqual({ account: BUYER.toBase58() })
  })

  it('build_buy_tx refuses a server transaction for a foreign program or fee payer', async () => {
    reply({ transaction: txB64(BUYER, [SystemProgram.programId]) })
    expect((await call('build_buy_tx', { buyer: BUYER.toBase58() })).text).toMatch(/foreign program/)
    reply({ transaction: txB64(key(7), [PROGRAM_ID]) })
    expect((await call('build_buy_tx', { buyer: BUYER.toBase58() })).text).toMatch(/fee payer/)
  })

  it('build_claim_tx surfaces the API reason', async () => {
    reply({ message: 'Nothing to claim: no price drop yet' }, 400)
    const r = await call('build_claim_tx', { receipt: RECEIPT.toBase58(), signer: BUYER.toBase58() })
    expect(r).toMatchObject({ isError: true, text: expect.stringMatching(/no price drop yet/) })
    expect(fetchMock.mock.calls[0][0]).toBe(`https://axios.test/api/actions/claim/${RECEIPT.toBase58()}`)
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
