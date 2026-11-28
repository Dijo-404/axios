import { Keypair, PublicKey } from '@solana/web3.js'
import { base58 } from './base58'

test('matches web3.js base58 (bs58), including leading zero bytes', () => {
  for (let i = 0; i < 20; i++) {
    const key = Keypair.generate().publicKey
    expect(base58(key.toBytes())).toBe(key.toBase58())
  }
  expect(base58(PublicKey.default.toBytes())).toBe('11111111111111111111111111111111')
  const leading = new Uint8Array(32)
  leading[2] = 7
  expect(base58(leading)).toBe(new PublicKey(leading).toBase58())
  expect(base58(new Uint8Array(64).fill(255))).toHaveLength(88)
})
