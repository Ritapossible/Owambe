import { describe, expect, it } from 'vitest'
import { toFeedTransaction } from './feed-rpc'

describe('toFeedTransaction', () => {
  it('appends lookup-table addresses after the message keys, writable first', () => {
    const tx = toFeedTransaction('sig', {
      blockTime: 10n,
      meta: {
        err: null,
        logMessages: ['a'],
        preTokenBalances: [{ accountIndex: 3, mint: 'm', owner: 'o', uiTokenAmount: { amount: '5' } }],
        postTokenBalances: null,
        loadedAddresses: { writable: ['W'], readonly: ['R'] },
      },
      transaction: { message: { accountKeys: ['k0', 'k1'] }, signatures: ['sig'] },
    })
    expect(tx.accountKeys).toEqual(['k0', 'k1', 'W', 'R'])
    expect(tx.blockTime).toBe(10)
    expect(tx.postTokenBalances).toEqual([])
    expect(tx.preTokenBalances[0]?.uiTokenAmount.amount).toBe('5')
  })
})
