import { describe, expect, it } from 'vitest'
import { ReceivedNote } from '@owambe/core'
import { NOTE_WIDTH, noteColor, planDrops } from './drops'

const NOW = 1_765_000_000_000

function note(n: number, naira = 500, at: number | null = NOW - 1_000): ReceivedNote {
  return { signature: `sig${n}`, amount: 1n, nairaValue: naira, at, partyId: 'p', noteNo: n, naira, rate: 1450 }
}

const half = () => 0.5

describe('planDrops', () => {
  it('drops each new note once, with its naira label', () => {
    const seen = new Set<string>()
    const first = planDrops([note(1, 200), note(2, 1000)], seen, { width: 400, now: NOW, inFlight: 0, rand: half })
    expect(first.map((d) => d.label)).toEqual(['₦200', '₦1,000'])
    expect(first.map((d) => d.delay)).toEqual([0, 180])

    const again = planDrops([note(1), note(2), note(3)], seen, { width: 400, now: NOW, inFlight: 2, rand: half })
    expect(again.map((d) => d.id)).toEqual(['sig3'])
  })

  it('skips notes from more than a minute ago, so reopening the app mid-party stays calm', () => {
    const seen = new Set<string>()
    const drops = planDrops([note(1, 500, NOW - 5 * 60_000), note(2, 500, null)], seen, {
      width: 400,
      now: NOW,
      inFlight: 0,
    })
    expect(drops.map((d) => d.id)).toEqual(['sig2'])
    expect(seen.has('sig1')).toBe(true)
  })

  it('keeps the screen to a set number of notes, showing the newest of a burst', () => {
    const burst = Array.from({ length: 30 }, (_, i) => note(i))
    const drops = planDrops(burst, new Set(), { width: 400, now: NOW, inFlight: 10, maxInFlight: 14 })
    expect(drops.map((d) => d.id)).toEqual(['sig26', 'sig27', 'sig28', 'sig29'])
    expect(planDrops([note(99)], new Set(), { width: 400, now: NOW, inFlight: 14 })).toEqual([])
  })

  it('keeps every note inside the screen width', () => {
    for (const r of [0, 0.999]) {
      const [d] = planDrops([note(1)], new Set(), { width: 360, now: NOW, inFlight: 0, rand: () => r })
      expect(d!.x).toBeGreaterThanOrEqual(0)
      expect(d!.x + NOTE_WIDTH).toBeLessThanOrEqual(360)
    }
  })

  it('gives bigger notes deeper colours', () => {
    expect(new Set([noteColor(200), noteColor(500), noteColor(1000)]).size).toBe(3)
  })
})
