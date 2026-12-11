import { formatNaira, ReceivedNote } from '@owambe/core'

/** Size of one falling note on screen, in points. */
export const NOTE_WIDTH = 92
export const NOTE_HEIGHT = 46

/** One note on its way down the celebrant's screen. */
export type Drop = {
  id: string
  label: string
  color: string
  /** Left edge, in points from the screen's left. */
  x: number
  /** ms to wait before it starts falling, so a burst arrives as a shower, not a block. */
  delay: number
  /** ms from top to bottom. */
  duration: number
  /** Starting angle and how far it turns on the way down, in degrees. */
  tilt: number
  spin: number
  /** 1 or -1: which way it drifts first. */
  sway: 1 | -1
}

/** Bigger notes get deeper colours, so a ₦1,000 shower looks richer than a ₦200 one. */
export function noteColor(naira: number): string {
  if (naira >= 1_000) return '#6B2D8C'
  if (naira >= 500) return '#2E7D4F'
  return '#1F6F8B'
}

/**
 * Picks which new notes fall and where. Notes already shown, notes older than `maxAgeMs` (so
 * reopening the app mid-party doesn't rain the whole evening at once) and anything past the
 * on-screen cap are marked seen and skipped.
 */
export function planDrops(
  notes: readonly ReceivedNote[],
  seen: Set<string>,
  opts: {
    width: number
    now: number
    inFlight: number
    rand?: () => number
    maxAgeMs?: number
    maxInFlight?: number
  },
): Drop[] {
  const rand = opts.rand ?? Math.random
  const maxAgeMs = opts.maxAgeMs ?? 60_000
  const room = Math.max(0, (opts.maxInFlight ?? 14) - opts.inFlight)

  const fresh: ReceivedNote[] = []
  for (const note of notes) {
    if (seen.has(note.signature)) continue
    seen.add(note.signature)
    if (note.at !== null && opts.now - note.at > maxAgeMs) continue
    fresh.push(note)
  }

  const span = Math.max(0, opts.width - NOTE_WIDTH)
  // When a burst is bigger than the room left, the newest notes are the ones that fall.
  const shown = room === 0 ? [] : fresh.slice(-room)
  return shown.map((note, i) => ({
    id: note.signature,
    label: formatNaira(note.nairaValue),
    color: noteColor(note.nairaValue),
    x: Math.round(rand() * span),
    delay: i * 180,
    duration: 2_400 + Math.round(rand() * 900),
    tilt: Math.round(rand() * 40 - 20),
    spin: Math.round(rand() * 120 - 60),
    sway: rand() < 0.5 ? -1 : 1,
  }))
}
