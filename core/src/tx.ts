import type { Address, Instruction, TransactionSigner } from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import { getTransferSolInstruction } from '@solana-program/system';
import {
  TOKEN_PROGRAM_ADDRESS,
  findAssociatedTokenPda,
  getApproveCheckedInstruction,
  getCreateAssociatedTokenIdempotentInstruction,
  getRevokeInstruction,
  getTransferCheckedInstruction,
} from '@solana-program/token';
import { LAMPORTS_PER_SIGNATURE, SPL_MEMO_PROGRAM_ADDRESS, USDC_DECIMALS } from './constants';
import { armMemo, partyMemo } from './memo';

/** A memo on the real SPL Memo v2 program. */
export function memoIx(text: string): Instruction {
  return getAddMemoInstruction({ memo: text }, { programAddress: SPL_MEMO_PROGRAM_ADDRESS });
}

export async function findUsdcAccount(owner: Address, mint: Address): Promise<Address> {
  const [ata] = await findAssociatedTokenPda({ owner, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  return ata;
}

/** Celebrant: create their own USDC account (idempotent) and mark the party. Signed by the celebrant. */
export function partySetupInstructions(p: {
  celebrant: TransactionSigner;
  celebrantAta: Address;
  mint: Address;
  partyId: string;
}): Instruction[] {
  return [
    getCreateAssociatedTokenIdempotentInstruction({
      payer: p.celebrant,
      ata: p.celebrantAta,
      owner: p.celebrant.address,
      mint: p.mint,
    }),
    memoIx(partyMemo(p.partyId)),
  ];
}

/**
 * Guest: arm the pouch in ONE wallet signature.
 * - approve the phone key as delegate for exactly `amount` (the cap, enforced by the token program)
 * - send the phone key SOL for flick fees
 * - memo naming the party
 */
export function armPouchInstructions(p: {
  guest: TransactionSigner;
  guestAta: Address;
  mint: Address;
  phoneKey: Address;
  amount: bigint;
  feeLamports: bigint;
  partyId: string;
  decimals?: number;
}): Instruction[] {
  if (p.amount <= 0n) throw new Error('Pouch amount must be positive');
  return [
    getApproveCheckedInstruction({
      source: p.guestAta,
      mint: p.mint,
      delegate: p.phoneKey,
      owner: p.guest,
      amount: p.amount,
      decimals: p.decimals ?? USDC_DECIMALS,
    }),
    getTransferSolInstruction({ source: p.guest, destination: p.phoneKey, amount: p.feeLamports }),
    memoIx(armMemo(p.partyId)),
  ];
}

/** Guest: one note, signed by the phone key as delegate (and fee payer). No wallet prompt. */
export function noteInstructions(p: {
  phoneKey: TransactionSigner;
  guestAta: Address;
  celebrantAta: Address;
  mint: Address;
  amount: bigint;
  memo: string;
  decimals?: number;
}): Instruction[] {
  return [
    getTransferCheckedInstruction({
      source: p.guestAta,
      mint: p.mint,
      destination: p.celebrantAta,
      authority: p.phoneKey,
      amount: p.amount,
      decimals: p.decimals ?? USDC_DECIMALS,
    }),
    memoIx(p.memo),
  ];
}

/**
 * Guest, end of party: the phone key sends ALL its SOL back to the guest, paying its own fee,
 * which leaves the account at exactly zero (allowed; anything between 0 and rent-exempt is not).
 */
export function sweepInstructions(p: { phoneKey: TransactionSigner; guest: Address; phoneKeyLamports: bigint }): Instruction[] {
  const amount = p.phoneKeyLamports - LAMPORTS_PER_SIGNATURE;
  if (amount <= 0n) return [];
  return [getTransferSolInstruction({ source: p.phoneKey, destination: p.guest, amount })];
}

/** Guest: clear the allowance on chain. Needs the wallet's signature. */
export function revokeInstructions(p: { guest: TransactionSigner; guestAta: Address }): Instruction[] {
  return [getRevokeInstruction({ source: p.guestAta, owner: p.guest })];
}
