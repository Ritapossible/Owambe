import { describe, expect, it } from 'vitest';
import {
  canSendNote,
  usdcOnPeg,
  createFlickDetector,
  encodeNoteMemo,
  encodePartyCode,
  formatNaira,
  formatUsdc,
  nairaToUsdcBaseUnits,
  newPartyId,
  nextNote,
  recentParties,
  notesLeft,
  parseNoteMemo,
  parsePartyCode,
  usdcBaseUnitsToNaira,
  type FlickState,
  type Sample,
} from '../src';

describe('pricing', () => {
  it('prices ₦1,000 at ₦1,450 per USDC, rounding down', () => {
    expect(nairaToUsdcBaseUnits(1_000, 1450)).toBe(689_655n);
  });
  it('never over-sends: the naira value of a note is at most its face value', () => {
    for (const rate of [1, 3.7, 999.99, 1450, 1612.345, 2000.5]) {
      const units = nairaToUsdcBaseUnits(1_000, rate);
      expect(Number(units) * rate).toBeLessThanOrEqual(1_000 * 1e6 + 1e-6);
    }
  });
  it('rejects bad input', () => {
    expect(() => nairaToUsdcBaseUnits(1_000, 0)).toThrow();
    expect(() => nairaToUsdcBaseUnits(1_000, Number.NaN)).toThrow();
    expect(() => nairaToUsdcBaseUnits(10.5, 1450)).toThrow();
  });
  it('converts back and formats', () => {
    expect(usdcBaseUnitsToNaira(689_655n, 1450)).toBe(1_000);
    expect(formatUsdc(689_655n)).toBe('0.68');
    expect(formatUsdc(2_000_000n)).toBe('2');
    expect(formatNaira(20000)).toBe('₦20,000');
    expect(formatNaira(1450.6)).toBe('₦1,451');
    expect(formatNaira(1234567)).toBe('₦1,234,567');
    expect(formatNaira(999)).toBe('₦999');
    expect(notesLeft(nairaToUsdcBaseUnits(20_000, 1450), 1_000, 1450)).toBe(20);
  });
});

describe('note memo', () => {
  it('round-trips, including from a program log line', () => {
    const memo = encodeNoteMemo({ partyId: 'Ab3dEf7h', noteNo: 12, naira: 1000, rate: 1450.123, name: 'Ada O.' });
    expect(memo).toBe('owambe:1:n:Ab3dEf7h:12:1000:1450.12:Ada%20O.');
    expect(parseNoteMemo(`Program log: Memo (len 44): "${memo}"`)).toEqual({ partyId: 'Ab3dEf7h', noteNo: 12, naira: 1000, rate: 1450.12, name: 'Ada O.' });
  });
  it('two notes with the same amount still differ', () => {
    const a = encodeNoteMemo({ partyId: 'Ab3dEf7h', noteNo: 1, naira: 1000, rate: 1450 });
    const b = encodeNoteMemo({ partyId: 'Ab3dEf7h', noteNo: 2, naira: 1000, rate: 1450 });
    expect(a).not.toBe(b);
  });
  it('strips characters that would break the format', () => {
    expect(encodeNoteMemo({ partyId: 'Ab3dEf7h', noteNo: 1, naira: 1000, rate: 1450, name: 'a:b"c' })).toBe('owambe:1:n:Ab3dEf7h:1:1000:1450.00:abc');
  });
  it('ignores memos that are not Owambe notes', () => {
    expect(parseNoteMemo('hello')).toBeNull();
    expect(parseNoteMemo('owambe:1:arm:Ab3dEf7h')).toBeNull();
    expect(parseNoteMemo('owambe:1:n:bad:1:1000:1450.00')).toBeNull();
  });
});

describe('party code', () => {
  const to = 'GuestWa11etAddressxxxxxxxxxxxxxxxxxxxxxxxx';
  const valid = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
  it('round-trips', () => {
    const code = encodePartyCode({ to: valid as never, partyId: 'Ab3dEf7h', name: "Chidi's 40th" });
    expect(parsePartyCode(code)).toEqual({ to: valid, partyId: 'Ab3dEf7h', name: "Chidi's 40th" });
  });
  it('finds the code inside a shared message pasted whole', () => {
    const code = encodePartyCode({ to: valid as never, partyId: 'Ab3dEf7h', name: 'Tolu at 30' });
    const message = `Spray me at Tolu at 30 on Owambe! Open Owambe and paste:\n${code}\nSee you there`;
    expect(parsePartyCode(message)).toEqual({ to: valid, partyId: 'Ab3dEf7h', name: 'Tolu at 30' });
  });
  it('rejects other QR codes and bad addresses', () => {
    expect(parsePartyCode('https://example.com')).toBeNull();
    expect(parsePartyCode(`owambe:1?to=${to}&party=Ab3dEf7h`)).toBeNull();
    expect(parsePartyCode(`owambe:1?to=${valid}&party=short`)).toBeNull();
  });
  it('makes 8-character base58 party ids', () => {
    const id = newPartyId();
    expect(id).toMatch(/^[1-9A-HJ-NP-Za-km-z]{8}$/);
  });
});

describe('flick guards', () => {
  const ready: FlickState = {
    partyScanned: true,
    armed: true,
    holding: true,
    remainingAllowance: 2_000_000n,
    walletBalance: 50_000_000n,
    feeLamports: 2_000_000n,
    noteAmount: 689_655n,
    msSinceLastNote: 1_000,
    rateAgeMs: 10_000,
  };
  it('allows a note when everything is in place', () => {
    expect(canSendNote(ready)).toEqual({ ok: true });
    expect(canSendNote({ ...ready, usdPerUsdc: 0.9999 })).toEqual({ ok: true });
  });
  it.each([
    [{ partyScanned: false }, 'no-party'],
    [{ armed: false }, 'not-armed'],
    [{ holding: false }, 'not-holding'],
    [{ msSinceLastNote: 100 }, 'cooldown'],
    [{ rateAgeMs: 10 * 60_000 }, 'rate-stale'],
    [{ usdPerUsdc: 0.97 }, 'usdc-off-peg'],
    [{ usdPerUsdc: 1.02 }, 'usdc-off-peg'],
    [{ noteAmount: 0n }, 'zero-note'],
    [{ remainingAllowance: 600_000n }, 'over-cap'],
    [{ walletBalance: 100n }, 'low-balance'],
    [{ feeLamports: 894_000n }, 'no-fee-sol'],
  ] as const)('blocks %o with %s', (patch, reason) => {
    expect(canSendNote({ ...ready, ...patch })).toEqual({ ok: false, reason });
  });
});

describe('USDC peg', () => {
  it('counts USDC within 1% of $1, or an unknown price, as on its peg', () => {
    expect([0.99, 0.9999, 1.01, undefined].map((p) => usdcOnPeg(p))).toEqual([true, true, true, true]);
    expect([0.989, 1.011, Number.NaN].map((p) => usdcOnPeg(p))).toEqual([false, false, true]);
  });
});

describe('flick detector', () => {
  const rest = (t: number): Sample => ({ x: 0, y: 0, z: 1, t });
  function run(samples: Sample[]) {
    const d = createFlickDetector();
    return samples.filter((s) => d.push(s)).map((s) => s.t);
  }
  const still = Array.from({ length: 100 }, (_, i) => rest(i * 20));

  it('a phone at rest never flicks', () => {
    expect(run(still)).toEqual([]);
  });
  it('one sharp flick sends one note', () => {
    const trace = [...still.slice(0, 50), { x: 0.3, y: 2.6, z: 1.2, t: 1000 }, { x: 0.2, y: 2.2, z: 1.1, t: 1020 }, ...still.slice(52)];
    expect(run(trace)).toEqual([1000]);
  });
  it('dancing (steady moderate shaking) does not flick', () => {
    const dance = Array.from({ length: 200 }, (_, i) => ({ x: 0.5 * Math.sin(i / 3), y: 0.6 * Math.cos(i / 4), z: 1 + 0.4 * Math.sin(i / 5), t: i * 20 }));
    expect(run(dance)).toEqual([]);
  });
  it('two flicks 500 ms apart send two notes; 200 ms apart send one', () => {
    const spike = (t: number): Sample => ({ x: 0, y: 2.8, z: 1, t });
    const base = Array.from({ length: 150 }, (_, i) => rest(i * 20));
    const twoApart = [...base.slice(0, 50), spike(1000), ...base.slice(51, 75), spike(1500), ...base.slice(76)];
    expect(run(twoApart)).toEqual([1000, 1500]);
    const tooClose = [...base.slice(0, 50), spike(1000), ...base.slice(51, 60), spike(1200), ...base.slice(61)];
    expect(run(tooClose)).toEqual([1000]);
  });
});

describe('nextNote', () => {
  const full = nairaToUsdcBaseUnits(1_000, 1400);
  it('is a full note while one fits', () => {
    expect(nextNote(1_000, full * 3n, 1400)).toEqual({ amount: full, naira: 1_000 });
    expect(nextNote(1_000, full, 1400)).toEqual({ amount: full, naira: 1_000 });
  });
  it('takes what is left when at least half a note remains', () => {
    expect(nextNote(1_000, full - 29n, 1400)).toEqual({ amount: full - 29n, naira: 1_000 });
    expect(nextNote(1_000, (full + 1n) / 2n, 1400)).toEqual({ amount: (full + 1n) / 2n, naira: 500 });
  });
  it('leaves less than half a note to the pouch guard', () => {
    expect(nextNote(1_000, full / 3n, 1400)).toEqual({ amount: full, naira: 1_000 });
    expect(nextNote(1_000, 0n, 1400)).toEqual({ amount: full, naira: 1_000 });
  });
});

describe('recentParties', () => {
  it('groups memos by party, newest first, and counts notes', () => {
    const parties = recentParties([
      { memo: '[21] owambe:1:n:2kbb4pju:9:1000:1376.24', blockTime: 300n, err: null },
      { memo: '[21] owambe:1:n:2kbb4pju:8:1000:1376.24', blockTime: 290n, err: null },
      { memo: '[21] owambe:1:n:2kbb4pju:7:1000:1376.24', blockTime: 280n, err: { InstructionError: [0, 'x'] } },
      { memo: '[21] owambe:1:arm:2kbb4pju', blockTime: 200n, err: null },
      { memo: '[21] owambe:1:arm:Ab3dEf7h', blockTime: 100n, err: null },
      { memo: null, blockTime: 50n, err: null },
      { memo: 'something else', blockTime: 40n, err: null },
    ]);
    expect(parties).toEqual([
      { partyId: '2kbb4pju', notes: 2, firstSeenSec: 200 },
      { partyId: 'Ab3dEf7h', notes: 0, firstSeenSec: 100 },
    ]);
  });
});
