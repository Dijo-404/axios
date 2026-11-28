import { PublicKey } from '@solana/web3.js'

export type PayLink = { ok: true; product: string } | { ok: false; error: string }

const KEY_THEN_END = /^([1-9A-HJ-NP-Za-km-z]{32,44})\/?(?:[?#].*)?$/

/**
 * Product address from a Solana Pay transaction-request code that points at `${apiBase}/api/pay/<product>`,
 * the QR the web shop shows. Anything else (a transfer request, another scheme, host or path) is rejected.
 */
export function parsePayLink(text: string, apiBase: string): PayLink {
  const raw = text.trim()
  if (!/^solana:/i.test(raw)) return { ok: false, error: 'This is not a Solana Pay code.' }
  let link = raw.slice('solana:'.length)
  // Solana Pay percent-encodes a link that carries its own query string.
  if (/^https?%3a/i.test(link)) {
    try {
      link = decodeURIComponent(link)
    } catch {
      return { ok: false, error: 'This Solana Pay link is malformed.' }
    }
  }
  const prefix = `${apiBase.replace(/\/+$/, '')}/api/pay/`
  // The scheme and host are case-insensitive; the base58 product key after them is not.
  if (link.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) {
    return {
      ok: false,
      error: `Not an Axios checkout. Scan the Solana Pay code from ${apiBase.replace(/^https?:\/\//, '')}.`,
    }
  }
  const m = KEY_THEN_END.exec(link.slice(prefix.length))
  if (!m) return { ok: false, error: 'This Axios code has no valid product address.' }
  try {
    return { ok: true, product: new PublicKey(m[1]).toBase58() }
  } catch {
    return { ok: false, error: 'This Axios code has no valid product address.' }
  }
}
