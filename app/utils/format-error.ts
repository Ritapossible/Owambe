/** What people see whenever the phone can't get an answer from Solana devnet. */
export const NETWORK_MESSAGE = 'Can’t reach Solana devnet. Check your connection or turn off your VPN, then try again.'

/**
 * Signs that a request never got an answer: no DNS, no route, a timeout or a dropped connection.
 * Android reports these as Java exceptions inside "fetch failed" or "Network request failed".
 */
const NETWORK_PATTERNS = [
  /fetch failed/i,
  /network request failed/i,
  /failed to fetch/i,
  /networkerror/i,
  /unable to resolve host/i,
  /unknownhostexception/i,
  /no address associated with hostname/i,
  /sockettimeoutexception/i,
  /connectexception/i,
  /sslhandshakeexception/i,
  /econnrefused|econnreset|enotfound|etimedout|eai_again/i,
  /no answer from .* in time/i,
  /\btimed? ?out\b/i,
]

/** The error and every `cause` under it, outermost first. */
function chain(error: unknown): unknown[] {
  const seen: unknown[] = []
  let current: unknown = error
  while (current && seen.length < 6 && !seen.includes(current)) {
    seen.push(current)
    current = typeof current === 'object' && 'cause' in current ? (current as { cause?: unknown }).cause : undefined
  }
  return seen
}

function rawMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  if (typeof error === 'string') return error
  return ''
}

/** True when the error means the network couldn't be reached, not that the chain said no. */
export function isNetworkError(error: unknown): boolean {
  return chain(error).some((e) => {
    if (e instanceof Error && e.name === 'RpcUnreachableError') return true
    const message = rawMessage(e)
    return NETWORK_PATTERNS.some((pattern) => pattern.test(message))
  })
}

/** A message fit to show people: plain words for network trouble, the error's own message otherwise. */
export function formatError(error: unknown) {
  if (isNetworkError(error)) return NETWORK_MESSAGE
  const message = rawMessage(error).trim()
  return message.length > 0 ? message : 'Unknown error occurred'
}
