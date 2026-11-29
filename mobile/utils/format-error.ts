// Phantom can answer a signing request with a bare "Unexpected error" and nothing signed or sent (web, 29 Nov).
export const WALLET_HICCUP =
  "The wallet couldn't send this, and nothing was signed or sent. Open the wallet app, check the connected account, and try again."

function plain(error: unknown) {
  if (error instanceof Error) {
    return error.message
  }
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message)
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error
  }
  return 'Unknown error occurred'
}

export function formatError(error: unknown) {
  const message = plain(error)
  return /^unexpected error\.?$/i.test(message.trim()) ? WALLET_HICCUP : message
}
