import { blockhashExpired } from './format-error'
import type { SeekerWalletCapabilities } from '@solana-mobile/seeker-connect-react-native'
import { getBase64EncodedWireTransaction, getSignatureFromTransaction, getTransactionDecoder } from '@solana/kit'

/** The Mobile Wallet Adapter feature name for signing a transaction without the wallet sending it. */
export const SIGN_TRANSACTIONS_FEATURE = 'solana:signTransactions'

/**
 * How to get a transaction onto the chain with this wallet.
 *
 * `sign` (the default): the wallet only signs, and Owambe sends it to devnet itself (with backups). The
 * wallet's own network setting then can't decide where it lands (Phantom's Testnet Mode can point at
 * devnet or testnet), and the wallet session stays short.
 * `sign-and-send`: only for a wallet that says it can't sign alone but can sign and send.
 */
export function signingMode(capabilities: SeekerWalletCapabilities | undefined): 'sign' | 'sign-and-send' {
  if (!capabilities?.features?.length) return 'sign'
  if (capabilities.features.includes(SIGN_TRANSACTIONS_FEATURE)) return 'sign'
  return capabilities.supportsSignAndSendTransactions ? 'sign-and-send' : 'sign'
}

/** The signed transaction as the wallet returned it, ready to send, with its fee payer's signature. */
export function readSignedTransaction(bytes: Uint8Array) {
  const transaction = getTransactionDecoder().decode(bytes)
  const signature = getSignatureFromTransaction(transaction)
  return { signature, wire: getBase64EncodedWireTransaction(transaction) }
}

/**
 * Run one wallet send, and once more if its blockhash ran out while the wallet sheet was open: Phantom
 * can sit on "fetching fee" long enough for a devnet blockhash to die. Each try builds the transaction
 * afresh, so the second one carries a new blockhash. Nothing ran the first time, so nothing is sent twice.
 */
export async function retryOnExpiredBlockhash<T>(attempt: () => Promise<T>, tries = 2): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await attempt()
    } catch (error) {
      if (i >= tries || !blockhashExpired(error)) throw error
    }
  }
}
