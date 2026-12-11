import { describe, expect, it, vi } from 'vitest'
import { fetchRate, parseRateBody, rateAgeMs } from './rate'

describe('rate', () => {
  it('reads the proxy answer and ages it without trusting the phone clock against the server', () => {
    const rate = parseRateBody(
      { ngnPerUsdc: 1452.3, updatedAt: 1, fetchedAt: 2, ageMs: 20_000, stale: false, attribution: 'Data by CoinGecko' },
      5_000,
    )
    expect(rate.ngnPerUsdc).toBe(1452.3)
    expect(rateAgeMs(rate, 15_000)).toBe(30_000)
    expect(rateAgeMs(undefined, 15_000)).toBe(Number.POSITIVE_INFINITY)
  })

  it('refuses an answer with no price', () => {
    expect(() => parseRateBody({ error: 'Rate unavailable' }, 0)).toThrow(/no naira price/)
    // Far outside what the naira trades at: refused rather than priced with.
    expect(() => parseRateBody({ ngnPerUsdc: 14.5 }, 0)).toThrow(/looks wrong/)
    expect(() => parseRateBody({ ngnPerUsdc: 145_000 }, 0)).toThrow(/looks wrong/)
  })

  it('says plainly when no proxy is set or it fails', async () => {
    await expect(fetchRate('')).rejects.toThrow(/EXPO_PUBLIC_RATE_URL/)
    const f = vi.fn(async () => new Response('nope', { status: 502 }))
    await expect(fetchRate('https://x.test/api/rate', f as never)).rejects.toThrow(/502/)
  })
})
