import { describe, expect, it, vi } from 'vitest'
import {
  COINGECKO_PUBLIC_RATE_URL,
  describeNairaMove,
  fetchHistory,
  fetchRate,
  formatNairaIn,
  historyUrl,
  parseHistoryBody,
  parseRateBody,
  rateAgeMs,
} from './rate'
import { sparkPath } from './rate-chart'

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

  it('reads the extra CoinGecko fields and drops ones that look wrong', () => {
    const rate = parseRateBody(
      {
        ngnPerUsdc: 1400,
        usdPerUsdc: 0.9998,
        ngnChange24hPct: 0.42,
        perUsdc: { usd: 1, gbp: 0.8, xyz: 5, eur: -1, kes: 'lots' },
      },
      0,
    )
    expect(rate.usdPerUsdc).toBe(0.9998)
    expect(rate.ngnChange24hPct).toBe(0.42)
    expect(rate.perUsdc).toEqual({ usd: 1, gbp: 0.8 })
    const odd = parseRateBody({ ngnPerUsdc: 1400, usdPerUsdc: 7, ngnChange24hPct: 500, perUsdc: 'no' }, 0)
    expect([odd.usdPerUsdc, odd.ngnChange24hPct, odd.perUsdc]).toEqual([undefined, undefined, undefined])
  })

  it('turns naira into the guest’s own currency through USDC', () => {
    const rate = parseRateBody({ ngnPerUsdc: 1400, perUsdc: { gbp: 0.8, kes: 129.5 } }, 0)
    expect(formatNairaIn(10_000, rate, 'gbp')).toBe('£5.71')
    expect(formatNairaIn(14_000, rate, 'kes')).toBe('KSh1,295')
    expect(formatNairaIn(10_000, rate, 'eur')).toBeUndefined()
    expect(formatNairaIn(10_000, undefined, 'gbp')).toBeUndefined()
  })

  it('describes the naira’s move: USDC costing more naira means a weaker naira', () => {
    expect(describeNairaMove(0.42)).toBe('naira weaker 0.42% over 24h')
    expect(describeNairaMove(-1.5)).toBe('naira stronger 1.5% over 24h')
    expect(describeNairaMove(0.01)).toBe('naira steady over 24h')
    expect(describeNairaMove(undefined)).toBeUndefined()
  })

  it('reads the 24-hour history and finds it next to the rate', async () => {
    expect(historyUrl('https://x.test/api/rate')).toBe('https://x.test/api/history')
    expect(historyUrl('https://x.test/rate')).toBeUndefined()
    const h = parseHistoryBody({
      points: [
        [1, 1400],
        [2, 14],
        [3, 1428],
      ],
    })
    expect(h.points).toEqual([
      [1, 1400],
      [3, 1428],
    ])
    expect([h.low, h.high, h.changePct]).toEqual([1400, 1428, 2])
    expect(() => parseHistoryBody({ points: [[1, 1400]] })).toThrow(/no naira history/)
    const f = vi.fn(async () => new Response('x', { status: 503 }))
    await expect(fetchHistory('https://x.test/api/history', f as never)).rejects.toThrow(/503/)
  })

  it('draws the chart with the highest price at the top', () => {
    expect(
      sparkPath(
        [
          [0, 1400],
          [5, 1450],
          [10, 1425],
        ],
        100,
        20,
        0,
      ),
    ).toBe('M0.0,20.0 L50.0,0.0 L100.0,10.0')
    expect(sparkPath([[0, 1400]], 100, 20)).toBe('')
  })

  it('asks CoinGecko directly when the proxy can’t be reached, with no key', async () => {
    const asked: { url: string; headers: Record<string, string> }[] = []
    const f = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      asked.push({ url, headers: init.headers })
      if (url.includes('x.test')) throw new TypeError('Network request failed')
      return Response.json({
        'usd-coin': { ngn: 1368.2, usd: 0.9999, gbp: 0.773, ngn_24h_change: -0.1, last_updated_at: 1 },
      })
    })
    const rate = await fetchRate('https://x.test/api/rate', f as never, () => 5)
    expect(rate).toMatchObject({ ngnPerUsdc: 1368.2, usdPerUsdc: 0.9999, perUsdc: { gbp: 0.773 }, stale: false })
    expect(asked[1]!.url).toBe(COINGECKO_PUBLIC_RATE_URL)
    expect(JSON.stringify(asked[1]!.headers)).not.toMatch(/x-cg/i)
  })

  it('gives up on a request that hangs instead of waiting forever', async () => {
    const f = vi.fn(() => new Promise<Response>(() => {}))
    await expect(fetchRate('https://x.test/api/rate', f as never, Date.now, 20)).rejects.toThrow(/timed out/)
    expect(f).toHaveBeenCalledTimes(2)
  })
})
