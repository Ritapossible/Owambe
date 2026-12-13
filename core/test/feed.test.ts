import { generateKeyPairSigner, type Blockhash } from '@solana/kit';
import { FailedTransactionMetadata } from 'litesvm';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEE_FUND_LAMPORTS,
  fillPouchInstructions,
  encodeNoteMemo,
  findUsdcAccount,
  nairaToUsdcBaseUnits,
  noteInstructions,
  partySetupInstructions,
  readPouch,
  isSaneNairaRate,
  noteRate,
  priceNotes,
  readReceivedNote,
  signLocally,
  summariseParty,
  type FeedTransaction,
} from '../src';
import { mustSend, setup, tokenData } from './svm';

const MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
const CELEBRANT_ATA = 'C3LeBrAnTAtA1111111111111111111111111111111';
const GUEST_ATA = 'GuEstAtA11111111111111111111111111111111111';
const PARTY = 'Ab3dEf7h';

function noteTx(over: Partial<FeedTransaction> & { sent?: bigint; memo?: string } = {}): FeedTransaction {
  const sent = over.sent ?? 689_655n;
  const memo = over.memo ?? encodeNoteMemo({ partyId: PARTY, noteNo: 1, naira: 1000, rate: 1450, name: 'Tolu' });
  return {
    signature: 'sig1',
    blockTime: 1_765_400_000,
    err: null,
    accountKeys: ['phoneKey', GUEST_ATA, CELEBRANT_ATA, MINT],
    logMessages: ['Program MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr invoke [1]', `Program log: Memo (len 40): "${memo}"`],
    preTokenBalances: [
      { accountIndex: 1, mint: MINT, owner: 'GuestWallet1111', uiTokenAmount: { amount: '5000000' } },
      { accountIndex: 2, mint: MINT, owner: 'Celebrant', uiTokenAmount: { amount: '0' } },
    ],
    postTokenBalances: [
      { accountIndex: 1, mint: MINT, owner: 'GuestWallet1111', uiTokenAmount: { amount: String(5_000_000n - sent) } },
      { accountIndex: 2, mint: MINT, owner: 'Celebrant', uiTokenAmount: { amount: String(sent) } },
    ],
    ...over,
  };
}

const where = { celebrantAta: CELEBRANT_ATA, mint: MINT, partyId: PARTY };

describe('celebrant feed', () => {
  it('reads a note: amount from the chain, naira at the note’s own rate', () => {
    const note = readReceivedNote(noteTx(), where);
    expect(note).toMatchObject({ partyId: PARTY, noteNo: 1, name: 'Tolu', amount: 689_655n, from: 'GuestWallet1111', at: 1_765_400_000_000 });
    expect(note?.nairaValue).toBe(1000); // 0.689655 × 1450 = 999.9998, to the nearest naira
  });

  it('trusts the chain, not the memo, when the memo claims more than arrived', () => {
    const note = readReceivedNote(noteTx({ sent: 1_000n }), where);
    expect(note?.naira).toBe(1000); // what the memo says
    expect(note?.nairaValue).toBe(1); // what actually arrived
  });

  it('prices a note at its memo rate only when that rate is close to the celebrant’s own', () => {
    // A guest writes their own memo, so a made-up rate must not inflate the celebrant's total.
    const faked = encodeNoteMemo({ partyId: PARTY, noteNo: 1, naira: 1000, rate: 4900, name: 'Tolu' });
    expect(readReceivedNote(noteTx({ memo: faked }), { ...where, referenceRate: 1450 })?.nairaValue).toBe(1000);
    // Within 5 %, the memo rate (the price at the moment of the flick) stands.
    const close = encodeNoteMemo({ partyId: PARTY, noteNo: 1, naira: 1000, rate: 1500, name: 'Tolu' });
    expect(readReceivedNote(noteTx({ memo: close }), { ...where, referenceRate: 1450 })?.nairaValue).toBe(1034);
  });

  it('keeps memo rates inside the sane band when the celebrant has no rate yet, and re-prices later', () => {
    expect(isSaneNairaRate(1450)).toBe(true);
    expect(isSaneNairaRate(50)).toBe(false);
    expect(isSaneNairaRate(50_000)).toBe(false);
    expect(noteRate(1450)).toBe(1450);
    expect(noteRate(1_000_000)).toBeNull();
    expect(noteRate(1520, 1450)).toBe(1520);
    expect(noteRate(1600, 1450)).toBe(1450);
    expect(noteRate(1450, 9)).toBe(1450); // a broken reference is ignored

    const silly = encodeNoteMemo({ partyId: PARTY, noteNo: 1, naira: 1000, rate: 900_000, name: 'Tolu' });
    const note = readReceivedNote(noteTx({ memo: silly }), where)!;
    expect(note.amount).toBe(689_655n);
    expect(note.nairaValue).toBe(0);
    const [priced] = priceNotes([note], 1450);
    expect(priced?.nairaValue).toBe(1000);
    expect(note.nairaValue).toBe(0); // the original is left alone
    expect(summariseParty(priceNotes([note], 1450)).naira).toBe(1000);
  });

  it('ignores failed transactions, other parties, payments out and plain transfers', () => {
    expect(readReceivedNote(noteTx({ err: { InstructionError: [0, 'Custom'] } }), where)).toBeNull();
    expect(readReceivedNote(noteTx(), { ...where, partyId: 'Zz9yXw8v' })).toBeNull();
    expect(readReceivedNote(noteTx({ sent: -5n }), where)).toBeNull();
    expect(readReceivedNote(noteTx({ logMessages: ['Program log: hello'] }), where)).toBeNull();
    expect(readReceivedNote(noteTx({ accountKeys: ['a', 'b'] }), where)).toBeNull();
  });

  it('totals notes once each and ranks sprayers by what they sent', () => {
    const a = readReceivedNote(noteTx({ signature: 's1' }), where)!;
    const b = readReceivedNote(noteTx({ signature: 's2', sent: 1_379_310n }), where)!;
    const c = { ...a, signature: 's3', from: 'Other', name: undefined, amount: 2_000_000n, nairaValue: 2900 };
    const t = summariseParty([a, b, a, c]);
    expect(t.notes).toBe(3);
    expect(t.amount).toBe(689_655n + 1_379_310n + 2_000_000n);
    expect(t.sprayers.map((s) => s.label)).toEqual(['Tolu', 'Other']);
    expect(t.sprayers[0]?.notes).toBe(2);
  });
});

describe('signing on the phone', () => {
  it('signs a note with the pouch key alone and the token program accepts it', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);
    await mustSend(svm, celebrant, partySetupInstructions({ celebrant, celebrantAta, mint, partyId: PARTY }));
    const phoneKey = await generateKeyPairSigner();
    const pouchAta = await findUsdcAccount(phoneKey.address, mint);
    const amount = nairaToUsdcBaseUnits(2_000, 1450);
    await mustSend(svm, guest, fillPouchInstructions({ guest, guestAta, pouchAta, mint, phoneKey: phoneKey.address, amount, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }));

    const note = nairaToUsdcBaseUnits(1_000, 1450);
    const memo = encodeNoteMemo({ partyId: PARTY, noteNo: 1, naira: 1000, rate: 1450 });
    const lifetime = { blockhash: svm.latestBlockhash() as Blockhash, lastValidBlockHeight: 1_000_000n };
    const { transaction, signature, wire } = await signLocally(noteInstructions({ phoneKey, pouchAta, celebrantAta, mint, amount: note, memo }), phoneKey, lifetime);
    expect(typeof wire).toBe('string');
    expect(signature.length).toBeGreaterThan(80);
    const res = svm.sendTransaction(transaction);
    expect(res instanceof FailedTransactionMetadata).toBe(false);
    expect(readPouch(tokenData(svm, pouchAta)).balance).toBe(amount - note);
  });
});

describe('then and now', async () => {
  const { thenAndNow } = await import('../src');
  const note = (signature: string, rate: number, naira = 1000) => {
    const amount = nairaToUsdcBaseUnits(naira, rate);
    return { partyId: PARTY, noteNo: 1, naira, rate, signature, amount, nairaValue: naira, at: null };
  };

  it('compares the naira sprayed at the time with the same USDC at today’s rate', () => {
    const notes = [note('a', 1400), note('b', 1450), note('c', 1500)];
    const s = thenAndNow(notes, 1600)!;
    expect(s.notes).toBe(3);
    expect(s.nairaThen).toBeGreaterThanOrEqual(2997);
    expect(s.nairaThen).toBeLessThanOrEqual(3000);
    // 3000 naira at ~1450 is ~2.07 USDC; at 1600 that is ~3,310 naira.
    expect(s.nairaNow).toBeGreaterThan(3290);
    expect(s.change).toBe(s.nairaNow - s.nairaThen);
    expect([s.rateLow, s.rateHigh, s.rateNow]).toEqual([1400, 1500, 1600]);
  });

  it('counts a note once and uses the celebrant’s rate when a memo rate strays', () => {
    const padded = { ...note('d', 1450), rate: 3000 };
    const s = thenAndNow([note('a', 1450), note('a', 1450), padded], 1450, 1450)!;
    expect(s.notes).toBe(2);
    expect(s.rateHigh).toBe(1450);
  });

  it('says nothing without notes or with a rate that isn’t believable', () => {
    expect(thenAndNow([], 1450)).toBeNull();
    expect(thenAndNow([note('a', 1450)], 50)).toBeNull();
  });
});
