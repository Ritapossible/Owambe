import { generateKeyPairSigner } from '@solana/kit';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEE_FUND_LAMPORTS,
  armPouchInstructions,
  encodeNoteMemo,
  findUsdcAccount,
  nairaToUsdcBaseUnits,
  nextNote,
  noteInstructions,
  partySetupInstructions,
  readPouch,
  remainingFor,
  revokeInstructions,
  sweepInstructions,
  walletFeeInstructions,
  WALLET_COMPUTE_UNITS,
} from '../src';
import { getCreateAssociatedTokenIdempotentInstruction } from '@solana-program/token';
import { mustSend, send, setup, tokenData } from './svm';

const RATE = 1450; // naira per USDC, fixed for the test
const PARTY = 'Ab3dEf7h';

describe('the pouch on the real SPL Token program (LiteSVM)', () => {
  it('arms with one guest signature, sprays notes as the phone key, stops at the cap, sweeps and revokes', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);

    // Celebrant starts the party: creates their own USDC account.
    await mustSend(svm, celebrant, partySetupInstructions({ celebrant, celebrantAta, mint, partyId: PARTY }));

    // Guest arms a ₦3,000 pouch (three ₦1,000 notes) — ONE transaction signed only by the guest.
    const phoneKey = await generateKeyPairSigner();
    const note = nairaToUsdcBaseUnits(1_000, RATE);
    const pouch = nairaToUsdcBaseUnits(3_000, RATE);
    const arm = await mustSend(
      svm,
      guest,
      armPouchInstructions({ guest, guestAta, mint, phoneKey: phoneKey.address, amount: pouch, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }),
    );
    expect(arm.logs().some((l) => l.includes('owambe:1:arm:Ab3dEf7h'))).toBe(true);

    let state = readPouch(tokenData(svm, guestAta));
    expect(state.delegate).toBe(phoneKey.address);
    expect(remainingFor(state, phoneKey.address)).toBe(pouch);
    expect(svm.getBalance(phoneKey.address)).toBe(DEFAULT_FEE_FUND_LAMPORTS);
    const guestUsdcBefore = state.balance;

    // Three flicks: each note signed and paid for by the phone key alone.
    for (let n = 1; n <= 3; n++) {
      const memo = encodeNoteMemo({ partyId: PARTY, noteNo: n, naira: 1_000, rate: RATE, name: 'Ada' });
      const meta = await mustSend(svm, phoneKey, noteInstructions({ phoneKey, guestAta, celebrantAta, mint, amount: note, memo }));
      expect(meta.logs().join('\n')).toContain(`owambe:1:n:${PARTY}:${n}:1000`);
    }

    // The money moved straight from the guest's account to the celebrant's.
    expect(readPouch(tokenData(svm, celebrantAta)).balance).toBe(note * 3n);
    state = readPouch(tokenData(svm, guestAta));
    expect(state.balance).toBe(guestUsdcBefore - note * 3n);
    expect(remainingFor(state, phoneKey.address)).toBe(pouch - note * 3n);

    // A fourth note is over the cap: the token program refuses it, even though the guest has 97 USDC.
    const fourth = await send(
      svm,
      phoneKey,
      noteInstructions({ phoneKey, guestAta, celebrantAta, mint, amount: note, memo: encodeNoteMemo({ partyId: PARTY, noteNo: 4, naira: 1_000, rate: RATE }) }),
    );
    expect(fourth.ok).toBe(false);
    expect(readPouch(tokenData(svm, celebrantAta)).balance).toBe(note * 3n);

    // End of party: the phone key returns all its SOL (signing itself), leaving the account empty.
    const guestSolBefore = svm.getBalance(guest.address)!;
    const keyLamports = svm.getBalance(phoneKey.address)!;
    await mustSend(svm, phoneKey, sweepInstructions({ phoneKey, guest: guest.address, phoneKeyLamports: keyLamports }));
    expect(svm.getBalance(phoneKey.address) ?? 0n).toBe(0n);
    expect(svm.getBalance(guest.address)!).toBe(guestSolBefore + keyLamports - 5_000n);

    // Revoke (one more guest signature) clears the allowance.
    await mustSend(svm, guest, revokeInstructions({ guest, guestAta }));
    state = readPouch(tokenData(svm, guestAta));
    expect(state.delegate).toBeNull();
    expect(state.delegatedAmount).toBe(0n);
  });

  it('the first pouch opens the celebrant’s USDC account, with Owambe’s own fee settings, well inside the limit', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);
    const phoneKey = await generateKeyPairSigner();
    // Exactly what a guest's wallet signs (app/features/guest/pouch-actions.ts plus the wallet provider's
    // fee settings), with no setup transaction from the celebrant first.
    const ixs = [
      ...walletFeeInstructions(),
      getCreateAssociatedTokenIdempotentInstruction({ payer: guest, ata: celebrantAta, owner: celebrant.address, mint }),
      ...armPouchInstructions({ guest, guestAta, mint, phoneKey: phoneKey.address, amount: 2_000_000n, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }),
    ];
    const meta = await mustSend(svm, guest, ixs);
    expect(meta.computeUnitsConsumed()).toBeLessThan(BigInt(WALLET_COMPUTE_UNITS) / 2n);
    expect(svm.getAccount(celebrantAta)).toBeTruthy();
    // A second guest's pouch: the account already exists and the create is a no-op.
    await mustSend(svm, guest, ixs);
  });

  it('a different key cannot spend the allowance', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);
    await mustSend(svm, celebrant, partySetupInstructions({ celebrant, celebrantAta, mint, partyId: PARTY }));
    const phoneKey = await generateKeyPairSigner();
    const thief = await generateKeyPairSigner();
    svm.airdrop(thief.address, 1_000_000_000n as never);
    await mustSend(
      svm,
      guest,
      armPouchInstructions({ guest, guestAta, mint, phoneKey: phoneKey.address, amount: 5_000_000n, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }),
    );
    const r = await send(
      svm,
      thief,
      noteInstructions({ phoneKey: thief, guestAta, celebrantAta, mint, amount: 1_000_000n, memo: encodeNoteMemo({ partyId: PARTY, noteNo: 1, naira: 1_000, rate: RATE }) }),
    );
    expect(r.ok).toBe(false);
  });

  it('the last note takes what is left after the rate moved, then a top-up for the same key adds more', async () => {
    const { svm, mint, guest, celebrant, guestAta } = await setup();
    const celebrantAta = await findUsdcAccount(celebrant.address, mint);
    await mustSend(svm, celebrant, partySetupInstructions({ celebrant, celebrantAta, mint, partyId: PARTY }));
    const phoneKey = await generateKeyPairSigner();
    // Filled at ₦1,376.25, as on Rita's devnet test: ₦10,000 = 7.266121 USDC.
    const pouch = nairaToUsdcBaseUnits(10_000, 1376.25);
    await mustSend(svm, guest, armPouchInstructions({ guest, guestAta, mint, phoneKey: phoneKey.address, amount: pouch, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }));

    // Nine notes; the naira strengthens a hair to ₦1,376.24 after the fourth, so notes cost a little more.
    let left = pouch;
    for (let n = 1; n <= 9; n++) {
      const amount = nairaToUsdcBaseUnits(1_000, n <= 4 ? 1376.25 : 1376.24);
      await mustSend(svm, phoneKey, noteInstructions({ phoneKey, guestAta, celebrantAta, mint, amount, memo: encodeNoteMemo({ partyId: PARTY, noteNo: n, naira: 1_000, rate: 1376.24 }) }));
      left -= amount;
    }
    expect(remainingFor(readPouch(tokenData(svm, guestAta)), phoneKey.address)).toBe(726_588n);

    // A full ₦1,000 note no longer fits; the last note sends exactly what is left.
    const last = nextNote(1_000, left, 1376.24);
    expect(last).toEqual({ amount: 726_588n, naira: 1_000 });
    await mustSend(svm, phoneKey, noteInstructions({ phoneKey, guestAta, celebrantAta, mint, amount: last.amount, memo: encodeNoteMemo({ partyId: PARTY, noteNo: 10, naira: last.naira, rate: 1376.24 }) }));
    expect(readPouch(tokenData(svm, celebrantAta)).balance).toBe(pouch);
    expect(remainingFor(readPouch(tokenData(svm, guestAta)), phoneKey.address)).toBe(0n);

    // Top up: the same phone key gets a new allowance, and no SOL is sent when it still has enough.
    const keySol = svm.getBalance(phoneKey.address)!;
    const topUp = await mustSend(svm, guest, armPouchInstructions({ guest, guestAta, mint, phoneKey: phoneKey.address, amount: 2_000_000n, feeLamports: 0n, partyId: PARTY }));
    expect(topUp.logs().some((l) => l.includes('owambe:1:arm:Ab3dEf7h'))).toBe(true);
    expect(svm.getBalance(phoneKey.address)).toBe(keySol);
    expect(remainingFor(readPouch(tokenData(svm, guestAta)), phoneKey.address)).toBe(2_000_000n);
    await mustSend(svm, phoneKey, noteInstructions({ phoneKey, guestAta, celebrantAta, mint, amount: 1_000_000n, memo: encodeNoteMemo({ partyId: PARTY, noteNo: 11, naira: 1_376, rate: 1376.24 }) }));
  });

  it('re-arming replaces the old phone key (one delegate per account)', async () => {
    const { svm, mint, guest, guestAta } = await setup();
    const first = await generateKeyPairSigner();
    const second = await generateKeyPairSigner();
    for (const k of [first, second]) {
      await mustSend(
        svm,
        guest,
        armPouchInstructions({ guest, guestAta, mint, phoneKey: k.address, amount: 2_000_000n, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId: PARTY }),
      );
    }
    const state = readPouch(tokenData(svm, guestAta));
    expect(remainingFor(state, first.address)).toBe(0n);
    expect(remainingFor(state, second.address)).toBe(2_000_000n);
  });
});
