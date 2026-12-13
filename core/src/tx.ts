import type { Address, Instruction, TransactionSigner } from '@solana/kit';
import { address } from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import { getTransferSolInstruction } from '@solana-program/system';
import {
  TOKEN_PROGRAM_ADDRESS,
  findAssociatedTokenPda,
  getCloseAccountInstruction,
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
 * Guest: fill the pouch in ONE wallet signature. Also used to top it up.
 * - opens the pouch's own USDC account, owned by the key on the guest's phone (idempotent)
 * - sends `amount` USDC into it from the guest's USDC account: a plain transfer, so wallets show an
 *   ordinary send (an SPL approval to an unknown delegate is what Phantom blocks as unsafe)
 * - sends the pouch key SOL for note fees (none on a top-up that still has enough)
 * - memo naming the party
 * The pouch holds exactly what was sent, so it can never send more than that.
 */
export function fillPouchInstructions(p: {
  guest: TransactionSigner;
  guestAta: Address;
  pouchAta: Address;
  mint: Address;
  phoneKey: Address;
  amount: bigint;
  feeLamports: bigint;
  partyId: string;
  decimals?: number;
}): Instruction[] {
  if (p.amount <= 0n) throw new Error('Pouch amount must be positive');
  return [
    getCreateAssociatedTokenIdempotentInstruction({ payer: p.guest, ata: p.pouchAta, owner: p.phoneKey, mint: p.mint }),
    getTransferCheckedInstruction({
      source: p.guestAta,
      mint: p.mint,
      destination: p.pouchAta,
      authority: p.guest,
      amount: p.amount,
      decimals: p.decimals ?? USDC_DECIMALS,
    }),
    ...(p.feeLamports > 0n
      ? [getTransferSolInstruction({ source: p.guest, destination: p.phoneKey, amount: p.feeLamports })]
      : []),
    memoIx(armMemo(p.partyId)),
  ];
}

/** Guest: one note from the pouch, signed by the pouch key alone (it also pays the fee). No wallet prompt. */
export function noteInstructions(p: {
  phoneKey: TransactionSigner;
  pouchAta: Address;
  celebrantAta: Address;
  mint: Address;
  amount: bigint;
  memo: string;
  decimals?: number;
}): Instruction[] {
  return [
    getTransferCheckedInstruction({
      source: p.pouchAta,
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
 * Guest, end of party, signed by the pouch key alone (no wallet prompt): whatever USDC is left goes back
 * to the guest, the pouch's USDC account is closed with its rent going to the guest, and every lamport
 * the key holds goes back too, less its own fee. Afterwards the key holds nothing and is deleted.
 */
export function emptyPouchInstructions(p: {
  phoneKey: TransactionSigner;
  pouchAta: Address;
  /** false when the pouch's USDC account doesn't exist (nothing to return or close). */
  pouchAtaExists: boolean;
  usdcLeft: bigint;
  guest: Address;
  guestAta: Address;
  mint: Address;
  phoneKeyLamports: bigint;
  decimals?: number;
}): Instruction[] {
  const solBack = p.phoneKeyLamports - LAMPORTS_PER_SIGNATURE;
  if (!p.pouchAtaExists && solBack <= 0n) return [];
  return [
    ...(p.pouchAtaExists && p.usdcLeft > 0n
      ? [
          getTransferCheckedInstruction({
            source: p.pouchAta,
            mint: p.mint,
            destination: p.guestAta,
            authority: p.phoneKey,
            amount: p.usdcLeft,
            decimals: p.decimals ?? USDC_DECIMALS,
          }),
        ]
      : []),
    ...(p.pouchAtaExists ? [getCloseAccountInstruction({ account: p.pouchAta, destination: p.guest, owner: p.phoneKey })] : []),
    ...(solBack > 0n ? [getTransferSolInstruction({ source: p.phoneKey, destination: p.guest, amount: solBack })] : []),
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

/**
 * Compute limit and price for every transaction a wallet signs, so the wallet has nothing to estimate.
 * Phantom's devnet fee estimate often fails ("Couldn't fetch network fee"), and the request can then
 * end without an answer. The limit covers the largest wallet transaction (a pouch: open the
 * celebrant's USDC account, approve, send SOL, memo) with room to spare; the price makes the
 * priority fee WALLET_COMPUTE_UNITS × WALLET_MICRO_LAMPORTS_PER_UNIT / 1e6 = 1,000 lamports.
 */
export const COMPUTE_BUDGET_PROGRAM = address('ComputeBudget111111111111111111111111111111');
export const WALLET_COMPUTE_UNITS = 100_000;
export const WALLET_MICRO_LAMPORTS_PER_UNIT = 10_000n;

export function walletFeeInstructions(): Instruction[] {
  const limit = new Uint8Array(5);
  limit[0] = 2; // SetComputeUnitLimit(u32)
  new DataView(limit.buffer).setUint32(1, WALLET_COMPUTE_UNITS, true);
  const price = new Uint8Array(9);
  price[0] = 3; // SetComputeUnitPrice(u64 micro-lamports)
  new DataView(price.buffer).setBigUint64(1, WALLET_MICRO_LAMPORTS_PER_UNIT, true);
  return [
    { programAddress: COMPUTE_BUDGET_PROGRAM, data: limit },
    { programAddress: COMPUTE_BUDGET_PROGRAM, data: price },
  ];
}
