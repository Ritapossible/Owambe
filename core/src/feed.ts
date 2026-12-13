import { MAX_NGN_PER_USDC, MEMO_RATE_TOLERANCE, MIN_NGN_PER_USDC } from './constants';
import { parseNoteMemo, type NoteMemo } from './memo';
import { usdcBaseUnitsToNaira } from './pricing';

/**
 * The celebrant's live total.
 *
 * The celebrant's phone reads transactions that touched their USDC account and keeps the ones that
 * carry a note memo for this party. The amount always comes from the chain (the change in the
 * celebrant's token balance), never from the memo, so a guest can't claim more than they sent. The
 * naira figure is that amount at the rate the guest's phone priced the note with, but only when that
 * rate is believable: a guest writes their own memo, so `noteRate` checks it against the celebrant's
 * own fetched rate and falls back to that rate when the memo strays (see `priceNotes`).
 */

/** A party seen in the memos on the celebrant's USDC account. */
export type RecentParty = { partyId: string; notes: number; firstSeenSec: number | null };

const PARTY_IN_MEMO = /owambe:1:(n|arm|party):([1-9A-HJ-NP-Za-km-z]{8})(?![1-9A-HJ-NP-Za-km-z])/;

/**
 * The parties a celebrant's USDC account has seen, newest first, from the memo field that
 * getSignaturesForAddress already returns (no transaction fetches). Lets a celebrant whose phone lost
 * its saved party (a reinstall wipes it) open that party's live total again.
 */
export function recentParties(
  signatures: readonly { memo?: string | null; blockTime?: number | bigint | null; err?: unknown }[],
): RecentParty[] {
  const byId = new Map<string, RecentParty & { lastSeenSec: number }>();
  for (const s of signatures) {
    if (s.err || !s.memo) continue;
    const match = PARTY_IN_MEMO.exec(s.memo);
    if (!match) continue;
    const [, kind, partyId] = match as unknown as [string, string, string];
    const at = s.blockTime === null || s.blockTime === undefined ? null : Number(s.blockTime);
    const party = byId.get(partyId) ?? { partyId, notes: 0, firstSeenSec: at, lastSeenSec: at ?? 0 };
    if (kind === 'n') party.notes += 1;
    if (at !== null) {
      party.firstSeenSec = party.firstSeenSec === null ? at : Math.min(party.firstSeenSec, at);
      party.lastSeenSec = Math.max(party.lastSeenSec, at);
    }
    byId.set(partyId, party);
  }
  return [...byId.values()]
    .sort((a, b) => b.lastSeenSec - a.lastSeenSec)
    .map(({ partyId, notes, firstSeenSec }) => ({ partyId, notes, firstSeenSec }));
}

/** A naira price for 1 USDC that the app is willing to use. */
export function isSaneNairaRate(ngnPerUsdc: number): boolean {
  return Number.isFinite(ngnPerUsdc) && ngnPerUsdc >= MIN_NGN_PER_USDC && ngnPerUsdc <= MAX_NGN_PER_USDC;
}

/**
 * The rate to price a received note with. The memo's rate counts only when it is within
 * `tolerance` of the celebrant's own rate; otherwise the celebrant's rate is used. Without a rate of
 * the celebrant's own, a memo rate inside the sane band is used, and anything else prices at nothing.
 */
export function noteRate(memoRate: number, referenceRate?: number, tolerance = MEMO_RATE_TOLERANCE): number | null {
  if (referenceRate !== undefined && isSaneNairaRate(referenceRate)) {
    return Math.abs(memoRate - referenceRate) <= referenceRate * tolerance ? memoRate : referenceRate;
  }
  return isSaneNairaRate(memoRate) ? memoRate : null;
}

function nairaAt(amount: bigint, memoRate: number, referenceRate?: number): number {
  const rate = noteRate(memoRate, referenceRate);
  return rate === null ? 0 : usdcBaseUnitsToNaira(amount, rate);
}

/** Re-prices notes against the celebrant's own rate, once it is known. Returns new objects. */
export function priceNotes(notes: readonly ReceivedNote[], referenceRate?: number): ReceivedNote[] {
  return notes.map((n) => ({ ...n, nairaValue: nairaAt(n.amount, n.rate, referenceRate) }));
}

/** Token balance entry, as RPC getTransaction returns it in meta.pre/postTokenBalances. */
export type FeedTokenBalance = {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
};

/** The few fields of a confirmed transaction the feed needs, independent of the RPC client. */
export type FeedTransaction = {
  signature: string;
  /** Seconds since epoch, as RPC reports it. */
  blockTime: number | null;
  err: unknown;
  accountKeys: readonly string[];
  logMessages: readonly string[];
  preTokenBalances: readonly FeedTokenBalance[];
  postTokenBalances: readonly FeedTokenBalance[];
};

export type ReceivedNote = NoteMemo & {
  signature: string;
  /** USDC base units that actually arrived. */
  amount: bigint;
  /** Naira value of `amount`, to the nearest naira, at the note’s own rate when that rate checks out. */
  nairaValue: number;
  /** Wallet that owns the USDC account the note came from, when RPC reports it. */
  from?: string;
  /** Milliseconds since epoch, or null when the block time isn't known yet. */
  at: number | null;
};

function balanceAt(list: readonly FeedTokenBalance[], index: number, mint: string): bigint {
  const entry = list.find((b) => b.accountIndex === index && b.mint === mint);
  return entry ? BigInt(entry.uiTokenAmount.amount) : 0n;
}

export function readReceivedNote(
  tx: FeedTransaction,
  p: { celebrantAta: string; mint: string; partyId: string; referenceRate?: number },
): ReceivedNote | null {
  if (tx.err) return null;
  const index = tx.accountKeys.indexOf(p.celebrantAta);
  if (index < 0) return null;
  const amount = balanceAt(tx.postTokenBalances, index, p.mint) - balanceAt(tx.preTokenBalances, index, p.mint);
  if (amount <= 0n) return null;

  let memo: NoteMemo | null = null;
  for (const line of tx.logMessages) {
    const parsed = parseNoteMemo(line);
    if (parsed && parsed.partyId === p.partyId) {
      memo = parsed;
      break;
    }
  }
  if (!memo) return null;

  // The sender is the account of this mint whose balance went down.
  let from: string | undefined;
  for (const pre of tx.preTokenBalances) {
    if (pre.mint !== p.mint || pre.accountIndex === index) continue;
    if (balanceAt(tx.postTokenBalances, pre.accountIndex, p.mint) < BigInt(pre.uiTokenAmount.amount)) {
      from = pre.owner;
      break;
    }
  }

  return {
    ...memo,
    signature: tx.signature,
    amount,
    nairaValue: nairaAt(amount, memo.rate, p.referenceRate),
    from,
    at: tx.blockTime === null ? null : tx.blockTime * 1000,
  };
}

export type Sprayer = { key: string; label: string; notes: number; amount: bigint; naira: number };

export type PartyTotals = {
  notes: number;
  amount: bigint;
  naira: number;
  /** Biggest spender first. */
  sprayers: Sprayer[];
};

export function shortAddress(address: string): string {
  return address.length > 10 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;
}

/** Totals for the celebrant's screen. Notes with the same signature count once. */
export function summariseParty(notes: readonly ReceivedNote[]): PartyTotals {
  const seen = new Set<string>();
  const bySprayer = new Map<string, Sprayer>();
  let count = 0;
  let amount = 0n;
  let naira = 0;
  for (const n of notes) {
    if (seen.has(n.signature)) continue;
    seen.add(n.signature);
    count += 1;
    amount += n.amount;
    naira += n.nairaValue;
    const key = n.from ?? n.name ?? 'guest';
    const s = bySprayer.get(key) ?? { key, label: n.name ?? (n.from ? shortAddress(n.from) : 'A guest'), notes: 0, amount: 0n, naira: 0 };
    s.notes += 1;
    s.amount += n.amount;
    s.naira += n.nairaValue;
    if (n.name) s.label = n.name;
    bySprayer.set(key, s);
  }
  const sprayers = [...bySprayer.values()].sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0));
  return { notes: count, amount, naira, sprayers };
}

/**
 * Then and now: what the guests sprayed in naira at the moment each note landed, against what the
 * same USDC is worth at today's CoinGecko rate, and how far the naira moved across the party.
 * USDC holds its dollar value, so when the naira weakens the celebrant's gift is worth more in naira.
 */
export type ThenAndNow = {
  notes: number;
  /** Naira at each note's own (checked) rate. */
  nairaThen: number;
  /** The same USDC at `rateNow`. */
  nairaNow: number;
  /** nairaNow − nairaThen. */
  change: number;
  /** Lowest and highest naira rate the notes were priced at. */
  rateLow: number;
  rateHigh: number;
  rateNow: number;
};

export function thenAndNow(notes: readonly ReceivedNote[], rateNow: number, referenceRate?: number): ThenAndNow | null {
  if (!isSaneNairaRate(rateNow)) return null;
  const seen = new Set<string>();
  let amount = 0n;
  let nairaThen = 0;
  let rateLow = Infinity;
  let rateHigh = -Infinity;
  for (const n of notes) {
    if (seen.has(n.signature)) continue;
    const rate = noteRate(n.rate, referenceRate);
    if (rate === null) continue;
    seen.add(n.signature);
    amount += n.amount;
    nairaThen += usdcBaseUnitsToNaira(n.amount, rate);
    rateLow = Math.min(rateLow, rate);
    rateHigh = Math.max(rateHigh, rate);
  }
  if (seen.size === 0) return null;
  const nairaNow = usdcBaseUnitsToNaira(amount, rateNow);
  return { notes: seen.size, nairaThen, nairaNow, change: nairaNow - nairaThen, rateLow, rateHigh, rateNow };
}
