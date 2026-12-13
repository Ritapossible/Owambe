import { useEffect, useMemo, useRef, useState } from 'react'
import { Address, Signature } from '@solana/kit'
import { priceNotes, readReceivedNote, ReceivedNote, summariseParty } from '@owambe/core'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { fetchNewSignatures, NOT_YET, readInOrder } from './feed-pages'
import { RpcTransaction, toFeedTransaction } from './feed-rpc'

const POLL_MS = 3_000
/** Pause between transaction reads, so catching up on many notes stays under devnet's rate limit. */
const READ_PAUSE_MS = 150

/**
 * Watches the celebrant's USDC account and keeps every note for this party. Polls rather than
 * subscribing because public devnet websockets drop often; a missed poll just catches up next time.
 */
export function usePartyFeed({
  celebrantAta,
  partyId,
  startedAt,
  referenceRate,
}: {
  celebrantAta?: Address
  partyId?: string
  /** ms; transactions from before the party started are skipped without being fetched */
  startedAt?: number
  /** The celebrant's own naira rate; a note's memo rate counts only when it is close to this. */
  referenceRate?: number
}) {
  const { client } = useSeekerWallet()
  const [notes, setNotes] = useState<ReceivedNote[]>([])
  const [error, setError] = useState<unknown>(null)
  /** Rows still to read in the current catch-up, so the screen can say it is reading. */
  const [catchingUp, setCatchingUp] = useState<{ done: number; total: number } | null>(null)
  const newest = useRef<Signature | undefined>(undefined)

  useEffect(() => {
    if (!celebrantAta || !partyId) return
    let cancelled = false
    newest.current = undefined
    setNotes([])
    setCatchingUp(null)

    let running = false
    const since = startedAt ? Math.floor(startedAt / 1000) - 120 : 0

    async function poll() {
      if (running) return
      running = true
      try {
        // Every signature since the last poll, paging back if there are more than one page holds.
        const sigs = await fetchNewSignatures(
          (req) => client.rpc.getSignaturesForAddress(celebrantAta!, { ...req, commitment: 'confirmed' }).send(),
          { until: newest.current, sinceSec: since || undefined },
        )
        if (cancelled || sigs.length === 0) return
        // Oldest first, so the ticker reads in order. A transaction RPC can't serve yet stops the
        // pass there, and it is read again on the next poll rather than lost.
        const { newest: done, error: readError } = await readInOrder(
          sigs,
          async (s) => {
            if (s.err) return null
            if (s.blockTime !== null && s.blockTime !== undefined && Number(s.blockTime) < since) return null
            const tx = await client.rpc
              .getTransaction(s.signature, {
                commitment: 'confirmed',
                encoding: 'json',
                maxSupportedTransactionVersion: 0,
              })
              .send()
            if (!tx) return NOT_YET
            return readReceivedNote(toFeedTransaction(s.signature, tx as unknown as RpcTransaction), {
              celebrantAta: celebrantAta!,
              mint: AppConfig.usdcMint,
              partyId: partyId!,
            })
          },
          {
            pauseMs: READ_PAUSE_MS,
            // Each note goes on screen as soon as it is read: a long catch-up on a slow phone network
            // raises the total note by note instead of all at once at the end.
            onItem: (note) => {
              if (!cancelled)
                setNotes((prev) => (prev.some((n) => n.signature === note.signature) ? prev : [...prev, note]))
            },
            onProgress: (doneCount, total) => {
              if (!cancelled && total > 3) setCatchingUp(doneCount < total ? { done: doneCount, total } : null)
            },
          },
        )
        if (done) newest.current = done
        if (!cancelled) setCatchingUp(null)
        // Progress means the connection works; only a pass that read nothing counts as an error.
        if (!cancelled) setError(readError && !done ? readError : null)
      } catch (e) {
        if (!cancelled) setError(e)
      } finally {
        running = false
      }
    }

    void poll()
    const timer = setInterval(() => void poll(), POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [celebrantAta, client, partyId, startedAt])

  // Re-priced whenever the celebrant's rate updates, so a faked memo rate never reaches the total.
  const priced = useMemo(() => priceNotes(notes, referenceRate), [notes, referenceRate])
  return { notes: priced, totals: summariseParty(priced), error, catchingUp }
}
