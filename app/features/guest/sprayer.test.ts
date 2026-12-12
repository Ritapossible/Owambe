import { generateKeyPairSigner, Signature } from '@solana/kit'
import { describe, expect, it, vi } from 'vitest'
import { DEVNET_USDC_MINT, nairaToUsdcBaseUnits, parseNoteMemo } from '@owambe/core'
import { SprayContext, Sprayer, SprayerRpc } from './sprayer'

const CELEBRANT_ATA = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const GUEST_ATA = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'
const RATE = 1450
const NOTE = nairaToUsdcBaseUnits(1000, RATE)

async function make(over: Partial<SprayerRpc> = {}, noteNo = 0) {
  let t = 1_000_000
  const sent: string[] = []
  const rpc: SprayerRpc = {
    latestBlockhash: vi.fn(async () => ({
      blockhash: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG' as never,
      lastValidBlockHeight: 100n,
    })),
    send: vi.fn(async (wire) => void sent.push(wire)),
    statuses: vi.fn(async (sigs: Signature[]) => sigs.map(() => ({ err: null, landed: true }))),
    ...over,
  }
  const saveNoteNo = vi.fn(async () => {})
  const sprayer = new Sprayer(
    rpc,
    {
      signer: await generateKeyPairSigner(),
      partyId: 'Ab3dEf7h',
      sprayerName: 'Tolu',
      guestAta: GUEST_ATA as never,
      celebrantAta: CELEBRANT_ATA as never,
      mint: DEVNET_USDC_MINT,
      noteNaira: 1000,
    },
    noteNo,
    { onChange: vi.fn(), saveNoteNo, now: () => t },
  )
  return { sprayer, rpc, sent, saveNoteNo, tick: (ms: number) => (t += ms) }
}

const ctx = (over: Partial<SprayContext> = {}): SprayContext => ({
  holding: true,
  ngnPerUsdc: RATE,
  rateAgeMs: 1_000,
  remaining: NOTE * 3n,
  balance: NOTE * 10n,
  feeLamports: 2_000_000n,
  armed: true,
  ...over,
})

describe('Sprayer', () => {
  it('sends a signed note and numbers it after the last one used', async () => {
    const { sprayer, sent, saveNoteNo } = await make({}, 4)
    const r = await sprayer.spray(ctx())
    expect(r.ok).toBe(true)
    expect(sent).toHaveLength(1)
    expect(saveNoteNo).toHaveBeenCalledWith(5)
    expect(sprayer.notes[0]).toMatchObject({ noteNo: 5, naira: 1000, amount: NOTE, status: 'sending' })
  })

  it('never sends more than the pouch holds, counting notes still in flight', async () => {
    const { sprayer, sent, tick } = await make()
    const results = []
    for (let i = 0; i < 5; i++) {
      results.push(await sprayer.spray(ctx()))
      tick(400)
    }
    expect(sent).toHaveLength(3)
    expect(results.slice(3).map((r) => (r.ok ? 'ok' : r.reason))).toEqual(['over-cap', 'over-cap'])
  })

  it('holds back for the cooldown, a missing hold, a stale rate and an unarmed pouch', async () => {
    const { sprayer, tick } = await make()
    expect(await sprayer.spray(ctx({ holding: false }))).toMatchObject({ ok: false, reason: 'not-holding' })
    expect(await sprayer.spray(ctx({ rateAgeMs: 10 * 60_000 }))).toMatchObject({ ok: false, reason: 'rate-stale' })
    expect(await sprayer.spray(ctx({ armed: false }))).toMatchObject({ ok: false, reason: 'not-armed' })
    expect(await sprayer.spray(ctx({ usdPerUsdc: 0.95 }))).toMatchObject({ ok: false, reason: 'usdc-off-peg' })
    expect((await sprayer.spray(ctx())).ok).toBe(true)
    expect(await sprayer.spray(ctx())).toMatchObject({ ok: false, reason: 'cooldown' })
    tick(400)
    expect((await sprayer.spray(ctx())).ok).toBe(true)
  })

  it('reuses a blockhash for 30 seconds', async () => {
    const { sprayer, rpc, tick } = await make()
    await sprayer.spray(ctx())
    tick(400)
    await sprayer.spray(ctx())
    expect(rpc.latestBlockhash).toHaveBeenCalledTimes(1)
    tick(31_000)
    await sprayer.spray(ctx())
    expect(rpc.latestBlockhash).toHaveBeenCalledTimes(2)
  })

  it('marks a note failed when the network refuses it, and frees its share of the pouch', async () => {
    const { sprayer, tick } = await make({ send: vi.fn(async () => Promise.reject(new Error('Blockhash not found'))) })
    const r = await sprayer.spray(ctx({ remaining: NOTE }))
    expect(r).toMatchObject({ ok: false, reason: 'send-failed', error: 'Blockhash not found' })
    expect(sprayer.pending).toHaveLength(0)
    tick(400)
    expect((await sprayer.spray(ctx({ remaining: NOTE }))).ok).toBe(false)
  })

  it('marks notes landed once the chain confirms them', async () => {
    const { sprayer } = await make()
    await sprayer.spray(ctx())
    expect(await sprayer.refreshStatuses()).toBe(true)
    expect(sprayer.notes[0]?.status).toBe('landed')
    expect(sprayer.pending).toHaveLength(0)
  })

  it('writes a memo the celebrant’s phone can read back', async () => {
    const { sprayer, sent } = await make()
    await sprayer.spray(ctx())
    const text = Buffer.from(sent[0]!, 'base64').toString('latin1')
    const memo = parseNoteMemo(text)
    expect(memo).toMatchObject({ partyId: 'Ab3dEf7h', noteNo: 1, naira: 1000, rate: RATE, name: 'Tolu' })
  })
})
