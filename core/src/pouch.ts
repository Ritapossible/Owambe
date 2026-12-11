import type { Address, ReadonlyUint8Array } from '@solana/kit';
import { getTokenDecoder } from '@solana-program/token';

export type PouchOnChain = {
  /** The guest's USDC balance. */
  balance: bigint;
  /** The current delegate, if any. */
  delegate: Address | null;
  /** Remaining allowance for that delegate. */
  delegatedAmount: bigint;
};

/** Reads the pouch from the guest's USDC token account data. The chain is the source of truth. */
export function readPouch(tokenAccountData: ReadonlyUint8Array): PouchOnChain {
  const acct = getTokenDecoder().decode(tokenAccountData);
  return {
    balance: acct.amount,
    delegate: acct.delegate.__option === 'Some' ? acct.delegate.value : null,
    delegatedAmount: acct.delegatedAmount,
  };
}

/** Remaining spendable allowance for THIS phone key (0 if another key is the delegate). */
export function remainingFor(pouch: PouchOnChain, phoneKey: Address): bigint {
  return pouch.delegate === phoneKey ? pouch.delegatedAmount : 0n;
}
