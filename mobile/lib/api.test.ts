import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js'
import { requestTx } from './api'

const PROGRAM = new PublicKey('9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT')
const buyer = Keypair.generate().publicKey

function reply(feePayer: PublicKey, programId = PROGRAM, status = 200) {
  const tx = new Transaction({ feePayer, blockhash: PublicKey.default.toBase58(), lastValidBlockHeight: 1 }).add(
    new TransactionInstruction({ programId, keys: [{ pubkey: feePayer, isSigner: true, isWritable: true }] }),
  )
  const body = { transaction: tx.serialize({ requireAllSignatures: false }).toString('base64'), message: 'Buy X' }
  global.fetch = jest.fn(async () => ({ ok: status < 400, status, json: async () => body })) as unknown as typeof fetch
}

test('returns the server transaction when it is ours to sign', async () => {
  reply(buyer)
  const { transaction, message } = await requestTx('https://x', '/api/pay/p', buyer, PROGRAM)
  expect(transaction.feePayer?.equals(buyer)).toBe(true)
  expect(message).toBe('Buy X')
  expect(global.fetch).toHaveBeenCalledWith(
    'https://x/api/pay/p',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ account: buyer.toBase58() }) }),
  )
})

test('sends extra body fields with the account (set-price)', async () => {
  reply(buyer)
  await requestTx('https://x', '/api/merchant/set-price', buyer, PROGRAM, { price: '16.00' })
  expect(global.fetch).toHaveBeenCalledWith(
    'https://x/api/merchant/set-price',
    expect.objectContaining({ body: JSON.stringify({ account: buyer.toBase58(), price: '16.00' }) }),
  )
})

test('rejects another fee payer or another program', async () => {
  reply(Keypair.generate().publicKey)
  await expect(requestTx('https://x', '/p', buyer, PROGRAM)).rejects.toThrow('another fee payer')
  reply(buyer, SystemProgram.programId)
  await expect(requestTx('https://x', '/p', buyer, PROGRAM)).rejects.toThrow('another program')
})

test('surfaces the server error message, or the status when it is empty', async () => {
  global.fetch = jest.fn(async () => ({
    ok: false,
    status: 400,
    json: async () => ({ message: 'Nothing to claim' }),
  })) as never
  await expect(requestTx('https://x', '/p', buyer, PROGRAM)).rejects.toThrow('Nothing to claim')
  global.fetch = jest.fn(async () => ({ ok: false, status: 500, json: async () => ({ message: '' }) })) as never
  await expect(requestTx('https://x', '/p', buyer, PROGRAM)).rejects.toThrow('The server answered 500')
})
