import { generateKeyPairSigner } from '@solana/kit';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEE_FUND_LAMPORTS,
  emptyPouchInstructions,
  encodeNoteMemo,
  fillPouchInstructions,
  findUsdcAccount,
  nairaToUsdcBaseUnits,
  nextNote,
  noteInstructions,
  partySetupInstructions,
  readPouch,
  walletFeeInstructions,
  WALLET_COMPUTE_UNITS,
} from '../src';
import { getCreateAssociatedTokenIdempotentInstruction } from '@solana-program/token';
import { mustSend, send, setup, tokenData } from './svm';

const RATE = 1450; // naira per USDC, fixed for the test
const PARTY = 'Ab3dEf7h';
const memo = (noteNo: number, naira = 1_000, rate = RATE) => encodeNoteMemo({ partyId: PARTY, noteNo, naira, rate, name: 'Ada' });

describe('the pouch on the real SPL Token program (LiteSVM)', () => {
  it('fills with one guest signature, sprays notes as the pouch key, stops when empty, and empties back to the guest', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);
    await mustSend(svm, celebrant, partySetupInstructions({ celebrant, celebrantAta, mint, partyId: PARTY }));

    // Guest fills a ₦3,000 pouch (three ₦1,000 notes): ONE transaction signed only by the guest.
    const phoneKey = await generateKeyPairSigner();
    const pouchAta = await findUsdcAccount(phoneKey.address, mint);
    const note = nairaToUsdcBaseUnits(1_000, RATE);
    const pouch = nairaToUsdcBaseUnits(3_000, RATE);
    const guestUsdcBefore = readPouch(tokenData(svm, guestAta)).balance;
    const guestSolBefore = svm.getBalance(guest.address)!;
    const fill = await mustSend(
      svm,
      guest,
      fillPouchInstructions({ guest, guestAta, pouchAta, mint, phoneKey: phoneKey.address, amount: pouch, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }),
    );
    expect(fill.logs().some((l) => l.includes('owambe:1:arm:Ab3dEf7h'))).toBe(true);
    // No approval anywhere: the guest's own account has no delegate, the pouch simply holds the USDC.
    expect(readPouch(tokenData(svm, guestAta))).toMatchObject({ balance: guestUsdcBefore - pouch, delegate: null });
    expect(readPouch(tokenData(svm, pouchAta)).balance).toBe(pouch);
    expect(svm.getBalance(phoneKey.address)).toBe(DEFAULT_FEE_FUND_LAMPORTS);

    // Three flicks: each note signed and paid for by the pouch key alone.
    for (let n = 1; n <= 3; n++) {
      const meta = await mustSend(svm, phoneKey, noteInstructions({ phoneKey, pouchAta, celebrantAta, mint, amount: note, memo: memo(n) }));
      expect(meta.logs().join('\n')).toContain(`owambe:1:n:${PARTY}:${n}:1000`);
    }
    expect(readPouch(tokenData(svm, celebrantAta)).balance).toBe(note * 3n);
    const left = readPouch(tokenData(svm, pouchAta)).balance;
    expect(left).toBe(pouch - note * 3n);

    // A fourth note is more than the pouch holds: the token program refuses it, though the guest has plenty.
    const fourth = await send(svm, phoneKey, noteInstructions({ phoneKey, pouchAta, celebrantAta, mint, amount: note, memo: memo(4) }));
    expect(fourth.ok).toBe(false);
    expect(readPouch(tokenData(svm, celebrantAta)).balance).toBe(note * 3n);

    // End: the pouch key returns what is left, closes the pouch account and returns its SOL. No wallet prompt.
    await mustSend(
      svm,
      phoneKey,
      emptyPouchInstructions({ phoneKey, pouchAta, pouchAtaExists: true, usdcLeft: left, guest: guest.address, guestAta, mint, phoneKeyLamports: svm.getBalance(phoneKey.address)! }),
    );
    expect(svm.getBalance(phoneKey.address) ?? 0n).toBe(0n);
    expect(svm.getAccount(pouchAta)?.exists ?? false).toBe(false);
    expect(readPouch(tokenData(svm, guestAta)).balance).toBe(guestUsdcBefore - note * 3n);
    // The guest's SOL is all back but for fees: their wallet transaction, three notes, the refused fourth
    // (a refused transaction still pays its fee) and the empty. The pouch account's rent came back too.
    expect(guestSolBefore - svm.getBalance(guest.address)!).toBe(5_000n + 4n * 5_000n + 5_000n);
  });

  it('the first pouch opens the celebrant’s USDC account, with Owambe’s own fee settings, well inside the limit', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);
    const phoneKey = await generateKeyPairSigner();
    const pouchAta = await findUsdcAccount(phoneKey.address, mint);
    // Exactly what a guest's wallet signs (app/features/guest/pouch-actions.ts plus the wallet provider's
    // fee settings), with no setup transaction from the celebrant first.
    const ixs = [
      ...walletFeeInstructions(),
      getCreateAssociatedTokenIdempotentInstruction({ payer: guest, ata: celebrantAta, owner: celebrant.address, mint }),
      ...fillPouchInstructions({ guest, guestAta, pouchAta, mint, phoneKey: phoneKey.address, amount: 2_000_000n, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }),
    ];
    const meta = await mustSend(svm, guest, ixs);
    expect(meta.computeUnitsConsumed()).toBeLessThan(BigInt(WALLET_COMPUTE_UNITS) / 2n);
    expect(svm.getAccount(celebrantAta)).toBeTruthy();
    // A top-up: both accounts already exist and the creates are no-ops.
    await mustSend(svm, guest, ixs);
    expect(readPouch(tokenData(svm, pouchAta)).balance).toBe(4_000_000n);
  });

  it('a different key cannot spend from the pouch, and the pouch key cannot touch the guest’s account', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);
    await mustSend(svm, celebrant, partySetupInstructions({ celebrant, celebrantAta, mint, partyId: PARTY }));
    const phoneKey = await generateKeyPairSigner();
    const pouchAta = await findUsdcAccount(phoneKey.address, mint);
    const thief = await generateKeyPairSigner();
    svm.airdrop(thief.address, 1_000_000_000n as never);
    await mustSend(
      svm,
      guest,
      fillPouchInstructions({ guest, guestAta, pouchAta, mint, phoneKey: phoneKey.address, amount: 5_000_000n, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }),
    );
    const fromPouch = await send(svm, thief, noteInstructions({ phoneKey: thief, pouchAta, celebrantAta, mint, amount: 1_000_000n, memo: memo(1) }));
    expect(fromPouch.ok).toBe(false);
    const fromGuest = await send(svm, phoneKey, noteInstructions({ phoneKey, pouchAta: guestAta, celebrantAta, mint, amount: 1_000_000n, memo: memo(1) }));
    expect(fromGuest.ok).toBe(false);
  });

  it('the last note takes what is left after the rate moved, then a top-up for the same key adds more', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);
    await mustSend(svm, celebrant, partySetupInstructions({ celebrant, celebrantAta, mint, partyId: PARTY }));
    const phoneKey = await generateKeyPairSigner();
    const pouchAta = await findUsdcAccount(phoneKey.address, mint);
    // Filled at ₦1,376.25, as on Rita's devnet test: ₦10,000 = 7.266121 USDC.
    const pouch = nairaToUsdcBaseUnits(10_000, 1376.25);
    await mustSend(svm, guest, fillPouchInstructions({ guest, guestAta, pouchAta, mint, phoneKey: phoneKey.address, amount: pouch, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }));

    // Nine notes; the rate ticks to ₦1,376.24 after the fourth, so notes cost a hair more.
    for (let n = 1; n <= 9; n++) {
      const amount = nairaToUsdcBaseUnits(1_000, n <= 4 ? 1376.25 : 1376.24);
      await mustSend(svm, phoneKey, noteInstructions({ phoneKey, pouchAta, celebrantAta, mint, amount, memo: memo(n, 1_000, 1376.24) }));
    }
    const left = readPouch(tokenData(svm, pouchAta)).balance;
    expect(left).toBe(726_588n);

    // A full ₦1,000 note no longer fits; the last note sends exactly what is left.
    const last = nextNote(1_000, left, 1376.24);
    expect(last).toEqual({ amount: 726_588n, naira: 1_000 });
    await mustSend(svm, phoneKey, noteInstructions({ phoneKey, pouchAta, celebrantAta, mint, amount: last.amount, memo: memo(10, last.naira, 1376.24) }));
    expect(readPouch(tokenData(svm, celebrantAta)).balance).toBe(pouch);
    expect(readPouch(tokenData(svm, pouchAta)).balance).toBe(0n);

    // Top up: more USDC into the same pouch, and no SOL when the key still has enough.
    const keySol = svm.getBalance(phoneKey.address)!;
    const topUp = await mustSend(svm, guest, fillPouchInstructions({ guest, guestAta, pouchAta, mint, phoneKey: phoneKey.address, amount: 2_000_000n, feeLamports: 0n, partyId: PARTY }));
    expect(topUp.logs().some((l) => l.includes('owambe:1:arm:Ab3dEf7h'))).toBe(true);
    expect(svm.getBalance(phoneKey.address)).toBe(keySol);
    expect(readPouch(tokenData(svm, pouchAta)).balance).toBe(2_000_000n);
    await mustSend(svm, phoneKey, noteInstructions({ phoneKey, pouchAta, celebrantAta, mint, amount: 1_000_000n, memo: memo(11, 1_376, 1376.24) }));
  });

  it('emptying a pouch that never got its USDC account just returns the SOL', async () => {
    const { svm, mint, guest, guestAta } = await setup();
    const phoneKey = await generateKeyPairSigner();
    const pouchAta = await findUsdcAccount(phoneKey.address, mint);
    svm.airdrop(phoneKey.address, 2_000_000n as never);
    const ixs = emptyPouchInstructions({ phoneKey, pouchAta, pouchAtaExists: false, usdcLeft: 0n, guest: guest.address, guestAta, mint, phoneKeyLamports: 2_000_000n });
    expect(ixs).toHaveLength(1);
    await mustSend(svm, phoneKey, ixs);
    expect(svm.getBalance(phoneKey.address) ?? 0n).toBe(0n);
    expect(emptyPouchInstructions({ phoneKey, pouchAta, pouchAtaExists: false, usdcLeft: 0n, guest: guest.address, guestAta, mint, phoneKeyLamports: 0n })).toEqual([]);
  });
});
