import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Base64EncodedWireTransaction,
  type Blockhash,
  type Instruction,
  type Signature,
  type TransactionSigner,
} from '@solana/kit';

export type Lifetime = { blockhash: Blockhash; lastValidBlockHeight: bigint };

/**
 * Sign a transaction with keys held on this phone (the pouch key), no wallet prompt.
 * `feePayer` pays the fee; any other signer the instructions name signs too.
 */
export async function signLocally(instructions: Instruction[], feePayer: TransactionSigner, lifetime: Lifetime) {
  const transaction = await pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
    (m) => signTransactionMessageWithSigners(m),
  );
  const wire: Base64EncodedWireTransaction = getBase64EncodedWireTransaction(transaction);
  const signature: Signature = getSignatureFromTransaction(transaction);
  return { transaction, wire, signature };
}
