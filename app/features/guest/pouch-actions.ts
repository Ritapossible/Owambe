import {
  Address,
  createNoopSigner,
  getBase64Encoder,
  Instruction,
  Rpc,
  Signature,
  SolanaRpcApi,
  TransactionSigner,
} from '@solana/kit'
import { getCreateAssociatedTokenIdempotentInstruction } from '@solana-program/token'
import {
  DEFAULT_FEE_FUND_LAMPORTS,
  emptyPouchInstructions,
  fillPouchInstructions,
  nairaToUsdcBaseUnits,
  readPouch,
  signLocally,
} from '@owambe/core'
import { waitForSignature } from '@/utils/confirm'

type SendWithWallet = (instructions: Instruction[]) => Promise<string>

/**
 * Fill the pouch: ONE wallet approval that
 *  - makes sure the celebrant can receive USDC (creates their account only if it's missing),
 *  - sends the pouch amount, and no more, into the pouch key's own USDC account,
 *  - gives the pouch key a little SOL for note fees.
 * A plain send: wallets show it as one, with no "withdraw funds in the future" approval to block.
 */
export function armInstructions(p: {
  guest: Address
  guestAta: Address
  pouchAta: Address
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
      ...fillPouchInstructions({
        guest,
        guestAta: p.guestAta,
        pouchAta: p.pouchAta,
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

/** Top up: ONE wallet approval that sends `addUsdc` more into the SAME pouch, and fee SOL only if it is low. */
export function topUpInstructions(p: {
  guest: Address
  guestAta: Address
  pouchAta: Address
  mint: Address
  phoneKey: Address
  addUsdc: bigint
  feeLamports: bigint
  partyId: string
}): Instruction[] {
  return fillPouchInstructions({
    guest: createNoopSigner(p.guest),
    guestAta: p.guestAta,
    pouchAta: p.pouchAta,
    mint: p.mint,
    phoneKey: p.phoneKey,
    amount: p.addUsdc,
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
 * End of the party, signed by the pouch key alone (no wallet prompt): the USDC left in the pouch goes
 * back to the guest, the pouch's USDC account closes with its rent going to the guest, and every
 * lamport of fee SOL goes back too. Returns null when there is nothing to send back.
 */
export async function emptyPouch(
  rpc: Rpc<SolanaRpcApi>,
  signer: TransactionSigner,
  p: { guest: Address; guestAta: Address; pouchAta: Address; mint: Address },
): Promise<Signature | null> {
  const [{ value: lamports }, { value: pouchAccount }] = await Promise.all([
    rpc.getBalance(signer.address, { commitment: 'confirmed' }).send(),
    rpc.getAccountInfo(p.pouchAta, { commitment: 'confirmed', encoding: 'base64' }).send(),
  ])
  const usdcLeft = pouchAccount ? readPouch(getBase64Encoder().encode(pouchAccount.data[0])).balance : 0n
  const instructions = emptyPouchInstructions({
    phoneKey: signer,
    pouchAta: p.pouchAta,
    pouchAtaExists: !!pouchAccount,
    usdcLeft,
    guest: p.guest,
    guestAta: p.guestAta,
    mint: p.mint,
    phoneKeyLamports: lamports,
  })
  if (!instructions.length) return null
  const { value: latest } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const { wire, signature } = await signLocally(instructions, signer, latest)
  await rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
  await waitForSignature(rpc, signature)
  return signature
}
