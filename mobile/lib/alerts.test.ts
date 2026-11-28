import { newlyClaimable } from './alerts'

const m = (entries: [string, bigint][]) => new Map(entries)

test('the first poll only sets the baseline', () => {
  expect(newlyClaimable(null, m([['a', 4n]]))).toEqual([])
})

test('alerts once per change to a non-zero amount', () => {
  const p1 = m([
    ['a', 0n],
    ['b', 2n],
  ])
  const p2 = m([
    ['a', 4n], // price dropped
    ['b', 2n], // unchanged: no repeat
    ['c', 1n], // new receipt already claimable
  ])
  expect(newlyClaimable(p1, p2)).toEqual([
    ['a', 4n],
    ['c', 1n],
  ])
  expect(newlyClaimable(p2, p2)).toEqual([])
  // Claimed (0), then a further drop makes it claimable again.
  const p3 = m([['a', 0n]])
  expect(newlyClaimable(p2, p3)).toEqual([])
  expect(newlyClaimable(p3, m([['a', 2n]]))).toEqual([['a', 2n]])
})
