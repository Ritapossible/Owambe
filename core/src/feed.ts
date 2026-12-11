import { parseNoteMemo, type NoteMemo } from './memo';
import { usdcBaseUnitsToNaira } from './pricing';

/**
 * The celebrant's live total.
 *
 * The celebrant's phone reads transactions that touched their USDC account and keeps the ones that
 * carry a note memo for this party. The amount always comes from the chain (the change in the
 * celebrant's token balance), never from the memo, so a guest can't claim more than they sent. The
 * naira figure is that amount at the rate the guest's phone priced the note with.
 */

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
  /** Naira value of `amount` at the note’s own rate, to the nearest naira. */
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
  p: { celebrantAta: string; mint: string; partyId: string },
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
    nairaValue: usdcBaseUnitsToNaira(amount, memo.rate),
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
