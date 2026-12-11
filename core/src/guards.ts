import { MAX_RATE_AGE_MS, NOTE_COOLDOWN_MS } from './constants';

export type FlickState = {
  /** The guest has scanned a valid party code. */
  partyScanned: boolean;
  /** The phone key is the delegate on the guest's USDC account and its key is on this phone. */
  armed: boolean;
  /** The guest's thumb is on the spray button. */
  holding: boolean;
  /** delegatedAmount on the guest's USDC account (base units), read from chain. */
  remainingAllowance: bigint;
  /** The guest's USDC balance (base units). */
  walletBalance: bigint;
  /** Lamports held by the phone key. */
  feeLamports: bigint;
  /** Base units the next note would send. */
  noteAmount: bigint;
  msSinceLastNote: number;
  rateAgeMs: number;
};

export type FlickBlock =
  | 'no-party'
  | 'not-armed'
  | 'not-holding'
  | 'cooldown'
  | 'rate-stale'
  | 'zero-note'
  | 'over-cap'
  | 'low-balance'
  | 'no-fee-sol';

export type FlickDecision = { ok: true } | { ok: false; reason: FlickBlock };

/** Rent-exempt minimum for a 0-byte system account; the phone key must stay above it until the sweep. */
export const RENT_EXEMPT_EMPTY_ACCOUNT = 890_880n;

/** Decides whether a detected flick may send a note. Order matters: the first failing rule wins. */
export function canSendNote(s: FlickState, opts = { cooldownMs: NOTE_COOLDOWN_MS, maxRateAgeMs: MAX_RATE_AGE_MS, feePerNote: 5_000n }): FlickDecision {
  if (!s.partyScanned) return { ok: false, reason: 'no-party' };
  if (!s.armed) return { ok: false, reason: 'not-armed' };
  if (!s.holding) return { ok: false, reason: 'not-holding' };
  if (s.msSinceLastNote < opts.cooldownMs) return { ok: false, reason: 'cooldown' };
  if (s.rateAgeMs > opts.maxRateAgeMs) return { ok: false, reason: 'rate-stale' };
  if (s.noteAmount <= 0n) return { ok: false, reason: 'zero-note' };
  if (s.noteAmount > s.remainingAllowance) return { ok: false, reason: 'over-cap' };
  if (s.noteAmount > s.walletBalance) return { ok: false, reason: 'low-balance' };
  if (s.feeLamports - opts.feePerNote < RENT_EXEMPT_EMPTY_ACCOUNT) return { ok: false, reason: 'no-fee-sol' };
  return { ok: true };
}

export const FLICK_BLOCK_MESSAGES: Record<FlickBlock, string> = {
  'no-party': 'Scan the celebrant’s party code first.',
  'not-armed': 'Arm your pouch to start spraying.',
  'not-holding': 'Hold the spray button while you flick.',
  cooldown: 'Easy! One note at a time.',
  'rate-stale': 'Waiting for a fresh naira rate.',
  'zero-note': 'This note is too small to send.',
  'over-cap': 'Your pouch is empty. Arm a new one to keep spraying.',
  'low-balance': 'Your wallet doesn’t have enough USDC for this note.',
  'no-fee-sol': 'Your pouch is out of fee SOL. End the party and arm again.',
};
