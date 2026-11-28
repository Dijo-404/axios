// tUSDC has 6 decimals: 20 tUSDC = 20_000_000 base units.

/** Base units to exactly 2 decimals, truncated (never rounds up past what the vault pays). Same as web/lib/format.ts. */
export function formatTusdc(base: bigint): string {
  const abs = base < 0n ? -base : base
  const cents = ((abs % 1_000_000n) / 10_000n).toString().padStart(2, '0')
  return `${base < 0n ? '-' : ''}${abs / 1_000_000n}.${cents}`
}

/** "AbCd…WxYz" */
export function shortKey(key: { toBase58(): string } | string, n = 4): string {
  const s = typeof key === 'string' ? key : key.toBase58()
  return s.length <= 2 * n + 1 ? s : `${s.slice(0, n)}…${s.slice(-n)}`
}

/** 300n -> "5 min", 604800n -> "7 days": the largest whole unit. */
export function formatDuration(secs: bigint): string {
  const units: [bigint, string][] = [
    [86_400n, 'day'],
    [3_600n, 'hour'],
    [60n, 'min'],
  ]
  for (const [size, name] of units) {
    if (secs >= size && secs % size === 0n) {
      const n = secs / size
      return `${n} ${name}${name !== 'min' && n !== 1n ? 's' : ''}`
    }
  }
  return `${secs} s`
}

export function explorerTx(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`
}

export function explorerAddress(key: string): string {
  return `https://explorer.solana.com/address/${key}?cluster=devnet`
}
