import { claimable, claimableNow, maxRebate, owed, type PointLike, type ReceiptLike } from './rebate'

const T = 1_000_000n // 1 tUSDC
const receipt: ReceiptLike = {
  pricePaid: 20n * T,
  maxRebate: 4n * T,
  paid: 0n,
  reserved: 4n * T,
  firstPoint: 2n,
  purchaseTs: 1_000n,
  deadlineTs: 2_000n,
  status: 'open',
}
const point = (index: bigint, price: bigint, ts = 1_500n): PointLike => ({ index, price, ts, source: 'store' })
const GRACE = 600n

test('cap and owed', () => {
  expect(maxRebate(20n * T, 2000)).toBe(4n * T)
  expect(maxRebate(19_999_999n, 2000)).toBe(3_999_999n) // floor
  expect(owed(20n * T, 18n * T, 4n * T)).toBe(2n * T)
  expect(owed(20n * T, 10n * T, 4n * T)).toBe(4n * T) // capped
  expect(owed(20n * T, 21n * T, 4n * T)).toBe(0n)
  expect(claimable({ ...receipt, paid: 3n * T }, point(2n, 16n * T))).toBe(1n * T)
})

test('picks the cheapest eligible point, ties by lowest index', () => {
  const points = [point(1n, 10n * T), point(2n, 18n * T), point(4n, 16n * T), point(3n, 16n * T)]
  // #1 is before the purchase, so #3 at 16 wins.
  expect(claimableNow(receipt, points, 1_600n, GRACE)).toEqual({ best: points[3], amount: 4n * T })
})

test('nothing claimable outside the rules', () => {
  const drop = [point(2n, 16n * T)]
  expect(claimableNow({ ...receipt, status: 'settled' }, drop, 1_600n, GRACE).amount).toBe(0n)
  expect(claimableNow(receipt, [point(2n, 16n * T, 2_000n)], 1_600n, GRACE).amount).toBe(0n) // drop after window
  expect(claimableNow(receipt, drop, 2_600n, GRACE).amount).toBe(0n) // claim period closed
  expect(claimableNow(receipt, drop, 2_599n, GRACE).amount).toBe(4n * T) // last second of grace
  expect(claimableNow(receipt, [point(2n, 20n * T)], 1_600n, GRACE).amount).toBe(0n) // no drop
  expect(claimableNow({ ...receipt, paid: 4n * T }, drop, 1_600n, GRACE)).toEqual({ best: null, amount: 0n })
})
