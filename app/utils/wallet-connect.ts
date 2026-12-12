import type { SeekerConnectConfig, StoredAuthorization } from '@solana-mobile/seeker-connect-react-native'

/**
 * The chain Owambe falls back to asking the wallet for. Phantom (and some other wallets) turn down a
 * Mobile Wallet Adapter request for `solana:devnet` unless the wallet itself is switched to devnet,
 * and Seeker Connect reports that as "authorization declined" even though nobody tapped anything.
 * Every wallet accepts mainnet, and Owambe only needs the wallet to sign: it builds each transaction
 * with a devnet blockhash and sends it to devnet itself, so a transaction signed this way can only
 * ever land on devnet (mainnet has never seen that blockhash and refuses it).
 */
export const FALLBACK_WALLET_CHAIN = 'solana:mainnet'

type Sdk = {
  configure: (config: SeekerConnectConfig) => Promise<void>
  connect: () => Promise<StoredAuthorization>
}

function code(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : undefined
}

/**
 * Connects, working round the two ways a wallet that would happily connect still fails:
 * - `association-failed`: the wallet opened locked and lost the request while it was being unlocked.
 *   It is unlocked now, so the same request is sent once more.
 * - `authorization-declined` for devnet: the wallet isn't set to devnet. Asked again for mainnet,
 *   signing only (see FALLBACK_WALLET_CHAIN).
 * Anything else (cancelled, no wallet installed, a real "no" on the second ask) is passed on.
 */
export async function connectWithFallback(
  sdk: Sdk,
  base: Omit<SeekerConnectConfig, 'chain'>,
  chain: string,
): Promise<StoredAuthorization> {
  const chains = chain === FALLBACK_WALLET_CHAIN ? [chain] : [chain, FALLBACK_WALLET_CHAIN]
  for (let i = 0; ; i++) {
    const current = chains[i]!
    await sdk.configure({ ...base, chain: current })
    try {
      return await connectRetryingAssociation(sdk)
    } catch (error) {
      if (code(error) === 'authorization-declined' && i < chains.length - 1) continue
      throw error
    }
  }
}

async function connectRetryingAssociation(sdk: Sdk): Promise<StoredAuthorization> {
  try {
    return await sdk.connect()
  } catch (error) {
    if (code(error) !== 'association-failed') throw error
    return sdk.connect()
  }
}

/** True when the wallet was connected on another chain than Owambe's, so it may only sign. */
export function mustSignOnly(authorization: StoredAuthorization | null | undefined, chain: string): boolean {
  return !!authorization && authorization.chain !== chain
}

/** The chains a stored connection may be on and still be used. */
export function usableChain(authorization: StoredAuthorization | null | undefined, chain: string): boolean {
  return !!authorization && (authorization.chain === chain || authorization.chain === FALLBACK_WALLET_CHAIN)
}
