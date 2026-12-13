import { Rpc, Signature, SolanaRpcApi } from '@solana/kit'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Wait until a transaction is confirmed. Throws with the chain's error if it failed, or after
 * `timeoutMs` if it never landed (the blockhash may have expired).
 */
export async function waitForSignature(
  rpc: Pick<Rpc<SolanaRpcApi>, 'getSignatureStatuses'>,
  signature: Signature,
  { timeoutMs = 60_000, intervalMs = 1_000 }: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    // One failed status check (a busy RPC, a dropped connection) is not a failed transaction: ask again.
    const status = await rpc
      .getSignatureStatuses([signature])
      .send()
      .then(({ value }) => value[0])
      .catch(() => undefined)
    if (status?.err) throw new Error(`Transaction failed on chain: ${JSON.stringify(status.err)}`)
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return
    await sleep(intervalMs)
  }
  throw new Error('The transaction did not confirm in time. Check your connection and try again.')
}
