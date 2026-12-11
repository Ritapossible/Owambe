import { FeedTokenBalance, FeedTransaction } from '@owambe/core'

/** The parts of RPC getTransaction (encoding "json") that the feed reads. */
export type RpcTransaction = {
  blockTime?: bigint | number | null
  meta: {
    err: unknown
    logMessages?: readonly string[] | null
    preTokenBalances?: readonly RpcTokenBalance[] | null
    postTokenBalances?: readonly RpcTokenBalance[] | null
    loadedAddresses?: { writable: readonly string[]; readonly: readonly string[] } | null
  } | null
  transaction: { message: { accountKeys: readonly string[] }; signatures: readonly string[] }
}

type RpcTokenBalance = {
  accountIndex: number
  mint: string
  owner?: string
  uiTokenAmount: { amount: string }
}

/**
 * Account indexes in token balances count the message's keys first, then the addresses loaded
 * from lookup tables (writable, then read-only), so the keys are joined in that order.
 */
export function toFeedTransaction(signature: string, tx: RpcTransaction): FeedTransaction {
  const loaded = tx.meta?.loadedAddresses
  const balances = (list?: readonly RpcTokenBalance[] | null): FeedTokenBalance[] =>
    (list ?? []).map((b) => ({
      accountIndex: b.accountIndex,
      mint: b.mint,
      owner: b.owner,
      uiTokenAmount: { amount: b.uiTokenAmount.amount },
    }))
  return {
    signature,
    blockTime: tx.blockTime === null || tx.blockTime === undefined ? null : Number(tx.blockTime),
    err: tx.meta?.err ?? null,
    accountKeys: [...tx.transaction.message.accountKeys, ...(loaded?.writable ?? []), ...(loaded?.readonly ?? [])],
    logMessages: tx.meta?.logMessages ?? [],
    preTokenBalances: balances(tx.meta?.preTokenBalances),
    postTokenBalances: balances(tx.meta?.postTokenBalances),
  }
}
