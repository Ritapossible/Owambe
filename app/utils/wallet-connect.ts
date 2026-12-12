/**
 * Getting a wallet answer despite the two ways Phantom fails a request it would happily approve.
 *
 * - `authorization-declined` on a request made with a stored token: Phantom doesn't always honour
 *   the token it handed out earlier. Seeker Connect then forgets the token and reports "declined",
 *   though nobody tapped anything: the same request, sent again, authorizes from scratch and goes
 *   through. So a request that had a token is sent once more. Without a token, a decline is real.
 * - `association-failed`: the wallet opened locked and lost the request while it was being unlocked.
 *   It is unlocked now, so the request is sent once more.
 *
 * Owambe only ever asks for `solana:devnet`. Phantom must be in Testnet Mode with Solana Devnet picked:
 * it turns down every other network while in Testnet Mode, so there is nothing to fall back to.
 */

function code(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : undefined
}

export async function withWalletRetry<T>(hadToken: boolean, request: () => Promise<T>): Promise<T> {
  let staleTokenRetried = !hadToken
  let associationRetried = false
  for (;;) {
    try {
      return await request()
    } catch (error) {
      const c = code(error)
      if (c === 'authorization-declined' && !staleTokenRetried) {
        staleTokenRetried = true
        continue
      }
      if (c === 'association-failed' && !associationRetried) {
        associationRetried = true
        continue
      }
      throw error
    }
  }
}
