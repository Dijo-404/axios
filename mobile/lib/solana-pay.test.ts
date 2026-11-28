import { parsePayLink } from './solana-pay'

const BASE = 'https://axios-xi-seven.vercel.app'
const PRODUCT = 'EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz'

test.each([
  `solana:${BASE}/api/pay/${PRODUCT}`,
  `  solana:${BASE}/api/pay/${PRODUCT}/  `,
  `SOLANA:HTTPS://AXIOS-XI-SEVEN.VERCEL.APP/api/pay/${PRODUCT}`,
  `solana:${encodeURIComponent(`${BASE}/api/pay/${PRODUCT}?label=Axios`)}`,
])('accepts %s', (code) => {
  expect(parsePayLink(code, BASE)).toEqual({ ok: true, product: PRODUCT })
})

test('a trailing slash on the configured base still matches', () => {
  expect(parsePayLink(`solana:${BASE}/api/pay/${PRODUCT}`, `${BASE}/`)).toEqual({ ok: true, product: PRODUCT })
})

test.each([
  ['a plain URL', `${BASE}/api/pay/${PRODUCT}`],
  ['a transfer request', `solana:${PRODUCT}?amount=20`],
  ['plain http', `solana:http://axios-xi-seven.vercel.app/api/pay/${PRODUCT}`],
  ['another host', `solana:https://evil.example/api/pay/${PRODUCT}`],
  ['a lookalike host', `solana:https://axios-xi-seven.vercel.app.evil.example/api/pay/${PRODUCT}`],
  ['userinfo in front of another host', `solana:https://axios-xi-seven.vercel.app@evil.example/api/pay/${PRODUCT}`],
  ['another path', `solana:${BASE}/api/actions/claim/${PRODUCT}`],
  ['an extra path segment', `solana:${BASE}/api/pay/${PRODUCT}/x`],
  ['a bad key', `solana:${BASE}/api/pay/not-a-key`],
  ['a key of the wrong length', `solana:${BASE}/api/pay/${'1'.repeat(44)}`],
  ['bad percent-encoding', 'solana:https%3A%2F%2F%E0%A4%A'],
])('rejects %s', (_, code) => {
  expect(parsePayLink(code, BASE).ok).toBe(false)
})
