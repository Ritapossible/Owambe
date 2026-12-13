import { USDC_DECIMALS } from './constants';

const SCALE = 1_000_000n; // fixed-point scale for the rate (6 decimals)

function rateToFixed(ngnPerUsdc: number): bigint {
  if (!Number.isFinite(ngnPerUsdc) || ngnPerUsdc <= 0) {
    throw new RangeError(`Invalid naira rate: ${ngnPerUsdc}`);
  }
  return BigInt(Math.round(ngnPerUsdc * Number(SCALE)));
}

/**
 * USDC base units for a naira amount at a given rate, rounded DOWN so a note never over-sends.
 * Example: ₦1,000 at ₦1,450 per USDC → 689_655 base units (0.689655 USDC).
 */
export function nairaToUsdcBaseUnits(naira: number, ngnPerUsdc: number, decimals = USDC_DECIMALS): bigint {
  if (!Number.isInteger(naira) || naira < 0) throw new RangeError(`Naira must be a whole number ≥ 0: ${naira}`);
  const rate = rateToFixed(ngnPerUsdc);
  return (BigInt(naira) * 10n ** BigInt(decimals) * SCALE) / rate;
}

/** Naira value of a USDC base-unit amount, rounded to the nearest naira. */
export function usdcBaseUnitsToNaira(baseUnits: bigint, ngnPerUsdc: number, decimals = USDC_DECIMALS): number {
  const rate = rateToFixed(ngnPerUsdc);
  const denom = 10n ** BigInt(decimals) * SCALE;
  return Number((baseUnits * rate + denom / 2n) / denom);
}

/** "0.689655" style string for display. */
export function formatUsdc(baseUnits: bigint, decimals = USDC_DECIMALS, maxFraction = 2): string {
  const unit = 10n ** BigInt(decimals);
  const whole = baseUnits / unit;
  const frac = (baseUnits % unit).toString().padStart(decimals, '0').slice(0, maxFraction).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

/** "₦12,500". Grouped by hand so it reads the same on every phone, whatever locale data Hermes has. */
export function formatNaira(naira: number): string {
  const whole = Math.round(Math.abs(naira)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${naira < 0 ? '-' : ''}₦${whole}`;
}

/**
 * The note to send next. Usually a full note. When less than a full note is left in the pouch but at
 * least half of one, the last note takes exactly what is left, so a small move in the naira rate since
 * the pouch was filled never strands the final note. Below half a note, the full note is returned and
 * the pouch guard stops it.
 */
export function nextNote(noteNaira: number, remaining: bigint, ngnPerUsdc: number): { amount: bigint; naira: number } {
  const full = nairaToUsdcBaseUnits(noteNaira, ngnPerUsdc);
  if (full <= remaining || remaining <= 0n || remaining * 2n < full) return { amount: full, naira: noteNaira };
  return { amount: remaining, naira: Math.max(1, usdcBaseUnitsToNaira(remaining, ngnPerUsdc)) };
}

/** How many whole notes of `noteNaira` fit in a remaining allowance at the current rate. */
export function notesLeft(remaining: bigint, noteNaira: number, ngnPerUsdc: number): number {
  const note = nairaToUsdcBaseUnits(noteNaira, ngnPerUsdc);
  if (note === 0n) return 0;
  return Number(remaining / note);
}
