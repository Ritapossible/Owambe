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

/** Returns null for anything that isn't a valid Owambe party code. */
export function parsePartyCode(text: string): PartyCode | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith(`${SCHEME}?`)) return null;
  const q = new URLSearchParams(trimmed.slice(SCHEME.length + 1));
  const to = q.get('to') ?? '';
  const partyId = q.get('party') ?? '';
  if (!isAddress(to) || !isPartyId(partyId)) return null;
  const name = cleanName(q.get('name') ?? undefined);
  return name ? { to, partyId, name } : { to, partyId };
}
