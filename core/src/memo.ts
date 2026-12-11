/**
 * Memo formats. Memos are public on chain, so they carry ids and numbers, plus an optional
 * short display name the guest chooses to show the celebrant.
 *
 *   note:  owambe:1:n:<partyId>:<noteNo>:<naira>:<rate>[:<name>]
 *   arm:   owambe:1:arm:<partyId>
 *   party: owambe:1:party:<partyId>
 *
 * The note number makes every note transaction unique: two identical ₦1,000 notes sent within
 * one blockhash window would otherwise be the same transaction, and the second would be dropped.
 */
export const MEMO_PREFIX = 'owambe:1';
const PARTY_ID_RE = /^[1-9A-HJ-NP-Za-km-z]{8}$/;

export type NoteMemo = {
  partyId: string;
  noteNo: number;
  naira: number;
  /** naira per USDC used to price this note */
  rate: number;
  name?: string;
};

export function isPartyId(id: string): boolean {
  return PARTY_ID_RE.test(id);
}

export function cleanName(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const cleaned = name.replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 24);
  return cleaned || undefined;
}

export function encodeNoteMemo(m: NoteMemo): string {
  if (!isPartyId(m.partyId)) throw new Error(`Bad party id: ${m.partyId}`);
  if (!Number.isInteger(m.noteNo) || m.noteNo < 1) throw new Error(`Bad note number: ${m.noteNo}`);
  if (!Number.isInteger(m.naira) || m.naira < 1) throw new Error(`Bad naira value: ${m.naira}`);
  const parts = [MEMO_PREFIX, 'n', m.partyId, String(m.noteNo), String(m.naira), m.rate.toFixed(2)];
  const name = cleanName(m.name);
  if (name) parts.push(encodeURIComponent(name));
  return parts.join(':');
}

export function parseNoteMemo(text: string): NoteMemo | null {
  const start = text.indexOf(`${MEMO_PREFIX}:n:`);
  if (start < 0) return null;
  // Program logs wrap the memo in quotes; stop at the first quote or whitespace.
  const body = text.slice(start).split(/["\s]/)[0] ?? '';
  const parts = body.split(':');
  // owambe, 1, n, partyId, noteNo, naira, rate, [name]
  if (parts.length < 7 || parts.length > 8) return null;
  const [, , , partyId, noteNo, naira, rate, name] = parts as [string, string, string, string, string, string, string, string?];
  const memo: NoteMemo = { partyId, noteNo: Number(noteNo), naira: Number(naira), rate: Number(rate) };
  if (!isPartyId(partyId) || !Number.isInteger(memo.noteNo) || memo.noteNo < 1) return null;
  if (!Number.isInteger(memo.naira) || memo.naira < 1 || !(memo.rate > 0)) return null;
  if (name) {
    try {
      memo.name = cleanName(decodeURIComponent(name));
    } catch {
      /* ignore a broken name */
    }
  }
  return memo;
}

export const armMemo = (partyId: string) => `${MEMO_PREFIX}:arm:${partyId}`;
export const partyMemo = (partyId: string) => `${MEMO_PREFIX}:party:${partyId}`;
