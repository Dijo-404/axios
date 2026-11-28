import { formatTusdc, parsePrice } from './format'

test('a set-price entry: above 0, at most 2 decimals, up to 1000000 tUSDC', () => {
  expect(parsePrice('16')).toBe(16_000_000n)
  expect(parsePrice(' 18.5 ')).toBe(18_500_000n)
  expect(parsePrice('0.01')).toBe(10_000n)
  expect(parsePrice('1000000')).toBe(1_000_000_000_000n)
  for (const bad of ['', '0', '0.00', '-1', '16.001', '1e3', '16,50', '.5', '16.', 'abc', '1000000.01', '99999999']) {
    expect([bad, parsePrice(bad)]).toEqual([bad, null])
  }
})

test('what the app sends round-trips through the server rule', () => {
  // The client sends formatTusdc(v); the server parses it back to the same base units.
  for (const v of [16_000_000n, 20_000_000n, 18_500_000n, 10_000n]) expect(parsePrice(formatTusdc(v))).toBe(v)
})
