import { formatError, WALLET_HICCUP } from './format-error'

describe('formatError', () => {
  it("replaces the wallet's bare 'Unexpected error'", () => {
    expect(formatError(new Error('Unexpected error'))).toBe(WALLET_HICCUP)
    expect(formatError({ message: 'unexpected error.' })).toBe(WALLET_HICCUP)
  })
  it('keeps real messages', () => {
    expect(formatError(new Error('User rejected the request.'))).toBe('User rejected the request.')
    expect(formatError('Unexpected error: blockhash not found')).toBe('Unexpected error: blockhash not found')
    expect(formatError(null)).toBe('Unknown error occurred')
  })
})
