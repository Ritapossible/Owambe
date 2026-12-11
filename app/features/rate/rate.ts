import { isSaneNairaRate } from '@owambe/core'

/** What the rate proxy answers (see proxy/src/rate.ts). */
export type RateBody = {
  ngnPerUsdc: number
  updatedAt: number
  fetchedAt: number
  ageMs: number
  stale: boolean
  attribution: string
}

export type Rate = RateBody & {
  /** When this phone received the answer (phone clock, ms). */
  receivedAt: number
}

export function parseRateBody(json: unknown, receivedAt: number): Rate {
  const body = json as Partial<RateBody> | null
  const ngnPerUsdc = Number(body?.ngnPerUsdc)
  if (!Number.isFinite(ngnPerUsdc) || ngnPerUsdc <= 0) throw new Error('The rate service sent no naira price')
  // A price far outside what the naira trades at is a bad answer, not a reason to send notes at it.
  if (!isSaneNairaRate(ngnPerUsdc)) throw new Error('The rate service sent a naira price that looks wrong')
  return {
    ngnPerUsdc,
    updatedAt: Number(body?.updatedAt) || 0,
    fetchedAt: Number(body?.fetchedAt) || 0,
    ageMs: Math.max(0, Number(body?.ageMs) || 0),
    stale: Boolean(body?.stale),
    attribution: typeof body?.attribution === 'string' ? body.attribution : 'Data by CoinGecko',
    receivedAt,
  }
}

/** Age of the rate on this phone: how old the proxy said it was, plus the time since it arrived. */
export function rateAgeMs(rate: Rate | undefined, now: number): number {
  if (!rate) return Number.POSITIVE_INFINITY
  return rate.ageMs + Math.max(0, now - rate.receivedAt)
}

export async function fetchRate(
  url: string,
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<Rate> {
  if (!url) throw new Error('No rate service is set. Add EXPO_PUBLIC_RATE_URL to .env.')
  const res = await fetcher(url, { headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`The rate service answered ${res.status}`)
  return parseRateBody(await res.json(), now())
}
