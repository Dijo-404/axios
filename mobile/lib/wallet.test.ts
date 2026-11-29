import { PublicKey } from '@solana/web3.js'
import { accountKey } from './wallet'

const k = new PublicKey('zmA2qD6QZXDDL9FUSQS3SDq8WS1kihNrWNwAAYMArsq')

test('accepts a PublicKey, a restored base58 string, and nothing', () => {
  expect(accountKey({ address: k })?.equals(k)).toBe(true)
  expect(accountKey({ address: k.toBase58() })?.equals(k)).toBe(true)
  expect(accountKey(JSON.parse(JSON.stringify({ address: k })))?.equals(k)).toBe(true)
  expect(accountKey(null)).toBeNull()
  expect(accountKey({ address: 'not a key' })).toBeNull()
})
