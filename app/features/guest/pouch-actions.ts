import { Address, createNoopSigner, Instruction, Rpc, Signature, SolanaRpcApi, TransactionSigner } from '@solana/kit'
import { getCreateAssociatedTokenIdempotentInstruction } from '@solana-program/token'
import {
  armPouchInstructions,
  DEFAULT_FEE_FUND_LAMPORTS,
  nairaToUsdcBaseUnits,
  revokeInstructions,
  signLocally,
  sweepInstructions,
} from '@owambe/core'
import { waitForSignature } from '@/utils/confirm'

type SendWithWallet = (instructions: Instruction[]) => Promise<string>

/**
 * Arm the pouch: ONE wallet approval that
 *  - makes sure the celebrant can receive USDC (creates their account only if it's missing),
 *  - lets the pouch key spend up to the pouch amount, and no more,
 *  - gives the pouch key a little SOL for note fees.
 */
export function armInstructions(p: {
  guest: Address
  guestAta: Address
  celebrant: Address
  celebrantAta: Address
  mint: Address
  phoneKey: Address
  pouchNaira: number
  ngnPerUsdc: number
  partyId: string
}): { instructions: Instruction[]; amount: bigint } {
  const guest = createNoopSigner(p.guest)
  const amount = nairaToUsdcBaseUnits(p.pouchNaira, p.ngnPerUsdc)
  return {
    amount,
    instructions: [
      getCreateAssociatedTokenIdempotentInstruction({
        payer: guest,
        ata: p.celebrantAta,
        owner: p.celebrant,
        mint: p.mint,
      }),
      ...armPouchInstructions({
        guest,
        guestAta: p.guestAta,
        mint: p.mint,
        phoneKey: p.phoneKey,
        amount,
        feeLamports: DEFAULT_FEE_FUND_LAMPORTS,
        partyId: p.partyId,
      }),
    ],
  }
}

/** Below this much fee SOL on the pouch key, a top-up brings it back to the full fee fund. */
export const TOP_UP_FEE_FLOOR_LAMPORTS = 1_000_000n

/**
 * Top up: ONE wallet approval that gives the SAME pouch key a new allowance (what is still left plus
 * `addUsdc`; the token program's approve replaces the old figure) and, only if it is running low, fee SOL.
 */
export function topUpInstructions(p: {
  guest: Address
  guestAta: Address
  mint: Address
  phoneKey: Address
  stillLeft: bigint
  addUsdc: bigint
  feeLamports: bigint
  partyId: string
}): Instruction[] {
  return armPouchInstructions({
    guest: createNoopSigner(p.guest),
    guestAta: p.guestAta,
    mint: p.mint,
    phoneKey: p.phoneKey,
    amount: (p.stillLeft > 0n ? p.stillLeft : 0n) + p.addUsdc,
    feeLamports: p.feeLamports < TOP_UP_FEE_FLOOR_LAMPORTS ? DEFAULT_FEE_FUND_LAMPORTS - p.feeLamports : 0n,
    partyId: p.partyId,
  })
}

export async function sendAndConfirmWithWallet(
  rpc: Rpc<SolanaRpcApi>,
  sendTransactions: SendWithWallet,
  instructions: Instruction[],
): Promise<Signature> {
  const signature = (await sendTransactions(instructions)) as Signature
  await waitForSignature(rpc, signature)
  return signature
}

/**
 * End of the party: the pouch key sends every lamport it holds back to the guest. Returns null when
 * there is nothing worth sweeping.
 */
export async function sweepPouchKey(
  rpc: Rpc<SolanaRpcApi>,
  signer: TransactionSigner,
  guest: Address,
): Promise<Signature | null> {
  const { value: lamports } = await rpc.getBalance(signer.address, { commitment: 'confirmed' }).send()
  const instructions = sweepInstructions({ phoneKey: signer, guest, phoneKeyLamports: lamports })
  if (!instructions.length) return null
  const { value: latest } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const { wire, signature } = await signLocally(instructions, signer, latest)
  await rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
  await waitForSignature(rpc, signature)
  return signature
}

/** Clear the allowance on chain (optional; the pouch key is already deleted by then). */
export function revokeAllowanceInstructions(guest: Address, guestAta: Address): Instruction[] {
  return revokeInstructions({ guest: createNoopSigner(guest), guestAta })
}
