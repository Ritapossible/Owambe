import type { SeekerWalletCapabilities } from '@solana-mobile/seeker-connect-react-native'
import { getBase64EncodedWireTransaction, getSignatureFromTransaction, getTransactionDecoder } from '@solana/kit'

/** The Mobile Wallet Adapter feature name for signing a transaction without the wallet sending it. */
export const SIGN_TRANSACTIONS_FEATURE = 'solana:signTransactions'

/**
 * How to get a transaction onto the chain with this wallet.
 *
 * `sign`: the wallet only signs, and Owambe sends it through its own devnet addresses (with their
 * backups). That keeps the wallet session short and doesn't depend on which network the wallet
 * itself is set to (Phantom's Testnet Mode can point at devnet or testnet).
 * `sign-and-send`: the wallet signs and sends, for wallets that can't sign alone.
 */
export function signingMode(capabilities: SeekerWalletCapabilities | undefined): 'sign' | 'sign-and-send' {
  if (!capabilities) return 'sign-and-send'
  if (capabilities.features?.includes(SIGN_TRANSACTIONS_FEATURE)) return 'sign'
  return capabilities.supportsSignAndSendTransactions ? 'sign-and-send' : 'sign'
}

/** The signed transaction as the wallet returned it, ready to send, with its fee payer's signature. */
export function readSignedTransaction(bytes: Uint8Array) {
  const transaction = getTransactionDecoder().decode(bytes)
  const signature = getSignatureFromTransaction(transaction)
  return { signature, wire: getBase64EncodedWireTransaction(transaction) }
}
