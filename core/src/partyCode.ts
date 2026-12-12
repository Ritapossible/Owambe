import { isAddress, type Address } from '@solana/kit';
import { cleanName, isPartyId } from './memo';

/** What the celebrant's QR code carries. */
export type PartyCode = { to: Address; partyId: string; name?: string };

const SCHEME = 'owambe:1';
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function newPartyId(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(8);
  return Array.from(bytes, (b) => BASE58[b % 58]).join('');
}

export function encodePartyCode(code: PartyCode): string {
  if (!isPartyId(code.partyId)) throw new Error(`Bad party id: ${code.partyId}`);
  const q = new URLSearchParams({ to: code.to, party: code.partyId });
  const name = cleanName(code.name);
  if (name) q.set('name', name);
  return `${SCHEME}?${q.toString()}`;
}

/**
 * Reads a party code from a QR scan, or from a shared message pasted whole ("Spray me at … owambe:1?…"):
 * the code is the first run of text that starts with the scheme. Null for anything else.
 */
export function parsePartyCode(text: string): PartyCode | null {
  const start = text.indexOf(`${SCHEME}?`);
  if (start < 0) return null;
  const trimmed = text.slice(start).split(/\s/)[0]!;
  const q = new URLSearchParams(trimmed.slice(SCHEME.length + 1));
  const to = q.get('to') ?? '';
  const partyId = q.get('party') ?? '';
  if (!isAddress(to) || !isPartyId(partyId)) return null;
  const name = cleanName(q.get('name') ?? undefined);
  return name ? { to, partyId, name } : { to, partyId };
}
