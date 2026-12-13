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
    const code = kitCode(e)
    if (code !== undefined && code >= 8_100_000 && code < 8_100_100) return true
    const message = rawMessage(e)
    return NETWORK_PATTERNS.some((pattern) => pattern.test(message))
  })
}

/**
 * Plain words for each way a wallet interaction can fail. Codes come from Seeker Connect, which
 * talks to any Mobile Wallet Adapter wallet (Phantom, Solflare, Backpack, the Seeker wallet).
 */
export const WALLET_MESSAGES: Record<string, string> = {
  'association-failed':
    'Your wallet didn’t answer. Open your wallet app and unlock it, come back to Owambe, then tap Try again.',
  'authorization-declined':
    'Your wallet turned down the connection. In Phantom, check Testnet Mode is on with Solana Devnet picked, then tap Try again.',
  cancelled: 'You cancelled. Nothing was sent.',
  'no-activity': 'Owambe couldn’t open your wallet. Keep Owambe on screen, then tap Try again.',
  'no-wallet-found': 'No Solana wallet found on this phone. Install Phantom or Solflare, then try again.',
  'request-declined': 'You declined in your wallet. Nothing was sent.',
  'session-closed':
    'Your wallet closed the connection before it finished. Unlock your wallet first, then tap Try again and approve within a minute.',
}

/** Shown when the wallet has no devnet SOL for the network fee. */
export const NO_SOL_MESSAGE =
  'Your wallet needs a little devnet SOL for the network fee. Get free devnet SOL from the Solana faucet, then try again.'

const NO_SOL_PATTERNS = [/no record of a prior credit/i, /insufficient funds for fee/i, /insufficient lamports/i]

/** Shown when Solana turned a transaction down because its blockhash expired while the wallet was open. */
export const EXPIRED_MESSAGE =
  'That took too long in your wallet, so Solana turned it down. Nothing was sent. Tap Try again and approve within a minute.'

/**
 * @solana/kit error codes (release builds carry only the code, as "Solana error #…"). A failed preflight
 * (-32002) carries the transaction's own error as its cause.
 */
const KIT = {
  preflightFailed: -32002,
  accountNotFound: 7050003,
  noFundsForFee: 7050005,
  alreadyProcessed: 7050007,
  blockhashNotFound: 7050008,
  noFundsForRent: 7050031,
  instructionNoFunds: 4615006,
} as const

function kitCode(error: unknown): number | undefined {
  const context =
    error && typeof error === 'object' && 'context' in error ? (error as { context?: unknown }).context : undefined
  const code = context && typeof context === 'object' ? (context as { __code?: unknown }).__code : undefined
  if (typeof code === 'number') return code
  const match = /Solana error #(-?\d+)/.exec(rawMessage(error))
  return match ? Number(match[1]) : undefined
}

/**
 * True when the transaction's blockhash ran out before it reached Solana (the wallet sheet stayed open
 * too long). Nothing ran, so the same instructions can go again with a fresh blockhash.
 */
export function blockhashExpired(error: unknown): boolean {
  return chain(error).some(
    (e) =>
      kitCode(e) === KIT.blockhashNotFound ||
      /blockhash not found|block height exceeded|blockhash.*expired/i.test(rawMessage(e)),
  )
}

/** True when Solana refused the transaction in its preflight check, so it never ran and nothing moved. */
export function refusedBeforeSending(error: unknown): boolean {
  return chain(error).some((e) => kitCode(e) === KIT.preflightFailed)
}

/** Plain words for a transaction Solana turned down, from the kit codes anywhere in the error's causes. */
export function transactionErrorMessage(error: unknown): string | undefined {
  // 81000xx codes are the RPC transport (an HTTP error, a blocked header): network trouble, not a refusal.
  const codes = chain(error)
    .map(kitCode)
    .filter((c): c is number => c !== undefined && !(c >= 8_100_000 && c < 8_100_100))
  if (!codes.length) return undefined
  const has = (...wanted: number[]) => codes.some((c) => wanted.includes(c))
  if (has(KIT.accountNotFound, KIT.noFundsForFee, KIT.noFundsForRent, KIT.instructionNoFunds)) return NO_SOL_MESSAGE
  if (has(KIT.blockhashNotFound)) return EXPIRED_MESSAGE
  if (has(KIT.alreadyProcessed)) return 'That already went through. Pull down to refresh.'
  const inner = codes.find((c) => c !== KIT.preflightFailed)
  if (has(KIT.preflightFailed))
    return `Solana turned this down before it ran${inner ? ` (code ${inner})` : ''}. Nothing was sent. Tap Try again.`
  return `Solana reported an error (code ${codes[0]}). Tap Try again.`
}

/** The Seeker Connect error code on this error, if it is one. */
export function walletErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined
  const code = (error as { code?: unknown }).code
  if (typeof code !== 'string') return undefined
  const name = (error as { name?: unknown }).name
  return name === 'SeekerConnectError' || code in WALLET_MESSAGES || code === 'wallet-error' ? code : undefined
}

/** True when the failure came from the wallet app or the link to it, so trying again can help. */
export function isWalletError(error: unknown): boolean {
  return walletErrorCode(error) !== undefined
}

/** A message fit to show people: plain words for network trouble, the error's own message otherwise. */
export function formatError(error: unknown) {
  const code = walletErrorCode(error)
  if (code && WALLET_MESSAGES[code]) return WALLET_MESSAGES[code]
  if (code === 'wallet-error') return `Your wallet reported a problem: ${rawMessage(error).trim() || 'no details'}`
  if (chain(error).some((e) => NO_SOL_PATTERNS.some((pattern) => pattern.test(rawMessage(e))))) return NO_SOL_MESSAGE
  const fromSolana = transactionErrorMessage(error)
  if (fromSolana) return fromSolana
  if (isNetworkError(error)) return NETWORK_MESSAGE
  const message = rawMessage(error).trim()
  return message.length > 0 ? message : 'Unknown error occurred'
}
