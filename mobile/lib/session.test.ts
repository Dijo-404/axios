import { fetchSession, sessionCutHint, sessionLowest, type SessionView } from './session'

const json = {
  status: 'ready',
  reason: null,
  price: '20000000',
  lowest: '16000000',
  maxCutBps: 2500,
  minPrice: '16000000',
  expiresAt: 1_800_003_600,
  cooldownSecs: 60,
  nextAt: 1_799_999_940,
  uses: 2,
  maxUses: 5,
}

function reply(status: number, body: unknown) {
  global.fetch = jest.fn(async () => ({ ok: status < 400, status, json: async () => body })) as unknown as typeof fetch
}

test('fetchSession parses amounts as bigint and hits the session route', async () => {
  reply(200, json)
  const v = await fetchSession('https://x', 'Abc')
  expect(global.fetch).toHaveBeenCalledWith('https://x/api/merchant/session?account=Abc', expect.anything())
  expect(v).toMatchObject({
    status: 'ready',
    maxCutBps: 2500,
    minPrice: 16_000_000n,
    expiresAt: 1_800_003_600,
    uses: 2,
    maxUses: 5,
  })
})

test('fetchSession: null on 404, throws the server message otherwise', async () => {
  reply(404, { message: 'No session key for this wallet' })
  expect(await fetchSession('https://x', 'Abc')).toBeNull()
  reply(500, { message: 'boom' })
  await expect(fetchSession('https://x', 'Abc')).rejects.toThrow('boom')
})

test('sessionCutHint mirrors set_price_session', () => {
  const v = { maxCutBps: 2500, minPrice: 14_000_000n } as SessionView
  expect(sessionCutHint(v, 20_000_000n, 20_000_000n)).toContain('only cut below 20.00')
  expect(sessionCutHint(v, 20_000_000n, 13_990_000n)).toContain('floor is 14.00')
  expect(sessionCutHint(v, 20_000_000n, 14_990_000n)).toContain('lowest 15.00')
  expect(sessionCutHint(v, 20_000_000n, 15_000_000n)).toBeNull()
  // Band floor rounds up: 25% off 19.99 is 14.9925, so 14.99 is out and 15.00 is the lowest typed cut.
  expect(sessionCutHint(v, 19_990_000n, 14_990_000n)).toContain('lowest 15.00')
  expect(sessionCutHint(v, 19_990_000n, 15_000_000n)).toBeNull()
  expect(sessionLowest({ maxCutBps: 0, minPrice: 0n }, 20_000_000n)).toBe(20_000_000n)
})
