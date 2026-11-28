import { PublicKey, Transaction } from '@solana/web3.js'

/**
 * POST {account, ...body} to a transaction route of the web app (/api/pay/<product>, /api/actions/claim/<receipt>,
 * /api/merchant/set-price) and return the unsigned transaction it builds. The base URL is configurable, so the reply
 * is checked before the wallet sees it: our fee payer, and only Axios program instructions.
 */
export async function requestTx(
  apiBase: string,
  path: string,
  account: PublicKey,
  programId: PublicKey,
  body?: Record<string, unknown>,
): Promise<{ transaction: Transaction; message: string }> {
  const res = await fetch(`${apiBase}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ account: account.toBase58(), ...body }),
  })
  const reply: unknown = await res.json().catch(() => null)
  const { transaction, message } = (reply ?? {}) as { transaction?: unknown; message?: unknown }
  if (!res.ok || typeof transaction !== 'string') {
    throw new Error(typeof message === 'string' && message ? message : `The server answered ${res.status}`)
  }
  const tx = Transaction.from(Uint8Array.from(atob(transaction), (c) => c.charCodeAt(0)))
  if (!tx.feePayer?.equals(account)) throw new Error('The server built a transaction for another fee payer')
  if (!tx.instructions.length || tx.instructions.some((ix) => !ix.programId.equals(programId))) {
    throw new Error('The server built a transaction for another program')
  }
  return { transaction: tx, message: typeof message === 'string' ? message : '' }
}
