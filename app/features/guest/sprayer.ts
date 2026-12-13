import { Address, Base64EncodedWireTransaction, Signature, TransactionSigner } from '@solana/kit'
import {
  canSendNote,
  encodeNoteMemo,
  FlickBlock,
  Lifetime,
  nextNote,
  noteInstructions,
  signLocally,
} from '@owambe/core'
import { formatError } from '@/utils/format-error'

export type SentNote = {
  noteNo: number
  naira: number
  amount: bigint
  signature: Signature
  sentAt: number
  status: 'sending' | 'landed' | 'failed'
  error?: string
}

/** The two RPC calls the sprayer needs, so tests can stand in for the network. */
export type SprayerRpc = {
  latestBlockhash(): Promise<Lifetime>
  send(wire: Base64EncodedWireTransaction): Promise<void>
  statuses(signatures: Signature[]): Promise<({ err: unknown; landed: boolean } | null)[]>
}

export type SprayerInputs = {
  signer: TransactionSigner
  partyId: string
  sprayerName?: string
  /** The pouch's own USDC account, owned by the pouch key: every note comes from it. */
  pouchAta: Address
  celebrantAta: Address
  mint: Address
  noteNaira: number
}

/** What the screen knows at the moment of a flick. */
export type SprayContext = {
  holding: boolean
  ngnPerUsdc: number | undefined
  rateAgeMs: number
  /** CoinGecko's dollar price of USDC; undefined if the rate service didn't send one. */
  usdPerUsdc?: number
  /** From the chain; pending notes are taken off inside the sprayer. */
  remaining: bigint
  balance: bigint
  feeLamports: bigint
  armed: boolean
}

export type SprayResult =
  { ok: true; note: SentNote } | { ok: false; reason: FlickBlock | 'send-failed'; error?: string }

const BLOCKHASH_MAX_AGE_MS = 30_000
const FEE_PER_NOTE = 5_000n

/**
 * Sends notes signed by the pouch key. Every note is checked against the guards with the notes still
 * in flight taken off what is left in the pouch, so fast flicking can never queue more than the pouch holds.
 */
export class Sprayer {
  private lifetime: { value: Lifetime; at: number } | null = null
  private lastNoteAt = Number.NEGATIVE_INFINITY
  private busy = false
  readonly notes: SentNote[] = []

  constructor(
    private readonly rpc: SprayerRpc,
    private readonly inputs: SprayerInputs,
    private noteNo: number,
    private readonly hooks: { onChange: () => void; saveNoteNo: (n: number) => Promise<void>; now?: () => number },
  ) {}

  private now() {
    return (this.hooks.now ?? Date.now)()
  }

  get lastNoteNo() {
    return this.noteNo
  }

  /** Notes sent but not yet seen on chain. */
  get pending() {
    return this.notes.filter((n) => n.status === 'sending')
  }

  private async blockhash(): Promise<Lifetime> {
    if (!this.lifetime || this.now() - this.lifetime.at > BLOCKHASH_MAX_AGE_MS) {
      this.lifetime = { value: await this.rpc.latestBlockhash(), at: this.now() }
    }
    return this.lifetime.value
  }

  async spray(ctx: SprayContext): Promise<SprayResult> {
    if (this.busy) return { ok: false, reason: 'cooldown' }
    const pending = this.pending
    const inFlight = pending.reduce((sum, n) => sum + n.amount, 0n)
    // The last note takes what is left when the rate moved a hair since the pouch was filled.
    const { amount, naira } = ctx.ngnPerUsdc
      ? nextNote(this.inputs.noteNaira, ctx.remaining - inFlight, ctx.ngnPerUsdc)
      : { amount: 0n, naira: this.inputs.noteNaira }
    const decision = canSendNote({
      partyScanned: true,
      armed: ctx.armed,
      holding: ctx.holding,
      remainingAllowance: ctx.remaining - inFlight,
      walletBalance: ctx.balance - inFlight,
      feeLamports: ctx.feeLamports - BigInt(pending.length) * FEE_PER_NOTE,
      noteAmount: amount,
      msSinceLastNote: this.now() - this.lastNoteAt,
      rateAgeMs: ctx.rateAgeMs,
      usdPerUsdc: ctx.usdPerUsdc,
    })
    if (!decision.ok) return { ok: false, reason: decision.reason }

    this.busy = true
    this.lastNoteAt = this.now()
    const noteNo = this.noteNo + 1
    try {
      const memo = encodeNoteMemo({
        partyId: this.inputs.partyId,
        noteNo,
        naira,
        rate: ctx.ngnPerUsdc!,
        name: this.inputs.sprayerName,
      })
      const { signature, wire } = await signLocally(
        noteInstructions({
          phoneKey: this.inputs.signer,
          pouchAta: this.inputs.pouchAta,
          celebrantAta: this.inputs.celebrantAta,
          mint: this.inputs.mint,
          amount,
          memo,
        }),
        this.inputs.signer,
        await this.blockhash(),
      )
      // Count the note before it goes out, so a crash mid-send never reuses its number.
      this.noteNo = noteNo
      await this.hooks.saveNoteNo(noteNo)
      const note: SentNote = {
        noteNo,
        naira,
        amount,
        signature,
        sentAt: this.now(),
        status: 'sending',
      }
      this.notes.push(note)
      this.hooks.onChange()
      try {
        await this.rpc.send(wire)
      } catch (e) {
        note.status = 'failed'
        note.error = formatError(e)
        this.hooks.onChange()
        return { ok: false, reason: 'send-failed', error: note.error }
      }
      return { ok: true, note }
    } finally {
      this.busy = false
    }
  }

  /** Check notes still in flight. Returns true if any changed. */
  async refreshStatuses(): Promise<boolean> {
    const pending = this.pending
    if (!pending.length) return false
    const statuses = await this.rpc.statuses(pending.map((n) => n.signature))
    let changed = false
    pending.forEach((note, i) => {
      const s = statuses[i]
      if (!s) {
        // Never seen after the blockhash window: it was dropped.
        if (this.now() - note.sentAt > 90_000) {
          note.status = 'failed'
          note.error = 'The network dropped this note.'
          changed = true
        }
        return
      }
      if (s.err) {
        note.status = 'failed'
        note.error = 'The network refused this note.'
        changed = true
      } else if (s.landed) {
        note.status = 'landed'
        changed = true
      }
    })
    if (changed) this.hooks.onChange()
    return changed
  }
}
