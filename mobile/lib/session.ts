import { formatTusdc } from './format'

/** GET /api/merchant/session?account=: the wallet's PriceSession bounds (its price/lowest fields are unused: the card uses the live price). Amounts in base units, times in unix seconds. */
export type SessionView = {
  /** ended = revoked, expired or used up. */
  status: 'ready' | 'cooldown' | 'ended'
  reason: string | null
  maxCutBps: number
  minPrice: bigint
  expiresAt: number
  cooldownSecs: number
  nextAt: number
  uses: number
  /** 0 = unlimited. */
  maxUses: number
}

/** The wallet's session on the demo merchant, or null when it has none (404). */
export async function fetchSession(apiBase: string, account: string): Promise<SessionView | null> {
  const res = await fetch(`${apiBase}/api/merchant/session?account=${encodeURIComponent(account)}`, {
    headers: { Accept: 'application/json' },
  })
  if (res.status === 404) return null
  const j = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!res.ok || !j) throw new Error(typeof j?.message === 'string' ? j.message : `The server answered ${res.status}`)
  return {
    status: j.status as SessionView['status'],
    reason: typeof j.reason === 'string' ? j.reason : null,
    maxCutBps: Number(j.maxCutBps),
    minPrice: BigInt(j.minPrice as string),
    expiresAt: Number(j.expiresAt),
    cooldownSecs: Number(j.cooldownSecs),
    nextAt: Number(j.nextAt),
    uses: Number(j.uses),
    maxUses: Number(j.maxUses),
  }
}

/**
 * Lowest price one session change may set from `price` (the live product price): the band floor (ceil, as the
 * program's exact check) or min_price, rounded up to a cent since prices are typed in cents.
 */
export function sessionLowest(v: Pick<SessionView, 'maxCutBps' | 'minPrice'>, price: bigint): bigint {
  const band = (price * BigInt(10_000 - v.maxCutBps) + 9_999n) / 10_000n
  const low = band > v.minPrice ? band : v.minPrice
  return ((low + 9_999n) / 10_000n) * 10_000n
}

/** Why `typed` is not a cut the session may make from `price`, or null. Mirrors the server. */
export function sessionCutHint(
  v: Pick<SessionView, 'maxCutBps' | 'minPrice'>,
  price: bigint,
  typed: bigint,
): string | null {
  if (typed >= price) return `A session key can only cut below ${formatTusdc(price)}.`
  if (typed < v.minPrice) return `The session floor is ${formatTusdc(v.minPrice)}.`
  const lowest = sessionLowest(v, price)
  if (typed < lowest) return `At most ${v.maxCutBps / 100}% per change: lowest ${formatTusdc(lowest)}.`
  return null
}
