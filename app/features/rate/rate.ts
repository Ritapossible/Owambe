import { isSaneNairaRate } from '@owambe/core'

/** What the rate proxy answers (see proxy/src/rate.ts). */
export type RateBody = {
  ngnPerUsdc: number
  updatedAt: number
  fetchedAt: number
  ageMs: number
  stale: boolean
  attribution: string
  /** What 1 USDC trades at in US dollars on CoinGecko; spraying pauses if it leaves its $1 peg. */
  usdPerUsdc?: number
  /** How far the naira price of USDC moved in the last 24 hours, in percent. */
  ngnChange24hPct?: number
  /** 1 USDC in other currencies, keyed by lowercase code (usd, gbp, eur, …). */
  perUsdc?: Record<string, number>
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
    usdPerUsdc: inRange(body?.usdPerUsdc, 0.5, 1.5),
    ngnChange24hPct: inRange(body?.ngnChange24hPct, -100, 100),
    perUsdc: readPerUsdc(body?.perUsdc),
    receivedAt,
  }
}

function inRange(value: unknown, low: number, high: number): number | undefined {
  const n = typeof value === 'number' ? value : NaN
  return Number.isFinite(n) && n > low && n < high ? n : undefined
}

function readPerUsdc(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const out: Record<string, number> = {}
  for (const [code, price] of Object.entries(value)) {
    if (code in HOME_CURRENCIES && typeof price === 'number' && Number.isFinite(price) && price > 0) out[code] = price
  }
  return Object.keys(out).length ? out : undefined
}

/** Currencies a guest from abroad can see their naira notes in. All come from the same CoinGecko call. */
export const HOME_CURRENCIES = {
  usd: { symbol: '$', name: 'US dollar' },
  gbp: { symbol: '£', name: 'British pound' },
  eur: { symbol: '€', name: 'Euro' },
  cad: { symbol: 'CA$', name: 'Canadian dollar' },
  ghs: { symbol: 'GH₵', name: 'Ghanaian cedi' },
  kes: { symbol: 'KSh', name: 'Kenyan shilling' },
  zar: { symbol: 'R', name: 'South African rand' },
} as const

export type HomeCurrency = keyof typeof HOME_CURRENCIES

/** A naira amount in another currency, through USDC: naira ÷ (naira per USDC) × (currency per USDC). */
export function nairaIn(naira: number, rate: Rate | undefined, code: HomeCurrency): number | undefined {
  const per = rate?.perUsdc?.[code]
  if (!rate || !per) return undefined
  return (naira / rate.ngnPerUsdc) * per
}

/** "£5.48", or undefined when CoinGecko gave no price for that currency. */
export function formatNairaIn(naira: number, rate: Rate | undefined, code: HomeCurrency): string | undefined {
  const value = nairaIn(naira, rate, code)
  if (value === undefined) return undefined
  const digits = value >= 1000 ? 0 : 2
  const text = value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
  return `${HOME_CURRENCIES[code].symbol}${text}`
}

/** The naira's 24-hour move as words: "naira steady", "naira weaker 0.4% today". USDC up in naira = naira weaker. */
export function describeNairaMove(changePct: number | undefined): string | undefined {
  if (changePct === undefined) return undefined
  const size = Math.abs(changePct)
  if (size < 0.05) return 'naira steady over 24h'
  return `naira ${changePct > 0 ? 'weaker' : 'stronger'} ${size.toFixed(size < 1 ? 2 : 1)}% over 24h`
}

/** Age of the rate on this phone: how old the proxy said it was, plus the time since it arrived. */
export function rateAgeMs(rate: Rate | undefined, now: number): number {
  if (!rate) return Number.POSITIVE_INFINITY
  return rate.ageMs + Math.max(0, now - rate.receivedAt)
}

/**
 * CoinGecko's public price endpoint, asked directly when the rate proxy can't be reached (some mobile
 * networks can't resolve or reach vercel.app). No key: the CoinGecko key stays on the proxy and never
 * ships in the app. Same currencies as the proxy asks for.
 */
export const COINGECKO_PUBLIC_RATE_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=usd-coin&vs_currencies=ngn,usd,gbp,eur,cad,ghs,kes,zar&include_24hr_change=true&include_last_updated_at=true'

/** How long the phone waits for one rate answer before trying the next source. */
export const RATE_TIMEOUT_MS = 8_000

/** CoinGecko's own answer, shaped like the proxy's. */
export function parseCoingeckoPublic(json: unknown, receivedAt: number): Rate {
  const entry = (json as Record<string, Record<string, unknown>> | null)?.['usd-coin'] ?? {}
  const perUsdc: Record<string, number> = {}
  for (const code of Object.keys(HOME_CURRENCIES)) if (typeof entry[code] === 'number') perUsdc[code] = entry[code]
  const updated = Number(entry.last_updated_at)
  return parseRateBody(
    {
      ngnPerUsdc: entry.ngn,
      usdPerUsdc: entry.usd,
      ngnChange24hPct: entry.ngn_24h_change,
      perUsdc,
      updatedAt: Number.isFinite(updated) ? updated * 1000 : 0,
      fetchedAt: receivedAt,
      ageMs: 0,
      stale: false,
      attribution: 'Data by CoinGecko (https://www.coingecko.com)',
    },
    receivedAt,
  )
}

/** fetch with a time limit: a request on a bad network can otherwise hang with no answer and no error. */
export async function fetchJson(fetcher: typeof fetch, url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('The rate service timed out'))
    }, timeoutMs)
  })
  try {
    const res = await Promise.race([
      fetcher(url, { headers: { accept: 'application/json' }, signal: controller.signal }),
      timeout,
    ])
    if (!res.ok) throw new Error(`The rate service answered ${res.status}`)
    return await Promise.race([res.json(), timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** The rate from Owambe's proxy, or straight from CoinGecko when the proxy can't be reached. */
export async function fetchRate(
  url: string,
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
  timeoutMs: number = RATE_TIMEOUT_MS,
): Promise<Rate> {
  if (!url) throw new Error('No rate service is set. Add EXPO_PUBLIC_RATE_URL to .env.')
  try {
    return parseRateBody(await fetchJson(fetcher, url, timeoutMs), now())
  } catch (proxyError) {
    try {
      return parseCoingeckoPublic(await fetchJson(fetcher, COINGECKO_PUBLIC_RATE_URL, timeoutMs), now())
    } catch {
      throw proxyError
    }
  }
}

/** The naira price of USDC over the last 24 hours (proxy /api/history). */
export type History = { points: [number, number][]; low: number; high: number; changePct: number }

export function parseHistoryBody(json: unknown): History {
  const body = json as Partial<History> | null
  const points = (Array.isArray(body?.points) ? body.points : []).filter(
    (p): p is [number, number] =>
      Array.isArray(p) && Number.isFinite(p[0]) && typeof p[1] === 'number' && isSaneNairaRate(p[1]),
  )
  if (points.length < 2) throw new Error('The rate service sent no naira history')
  const values = points.map(([, v]) => v)
  const first = values[0]!
  const last = values[values.length - 1]!
  return { points, low: Math.min(...values), high: Math.max(...values), changePct: ((last - first) / first) * 100 }
}

/** /api/history next to /api/rate on the same proxy. */
export function historyUrl(rateUrl: string): string | undefined {
  return /\/api\/rate\/?$/.test(rateUrl) ? rateUrl.replace(/\/api\/rate\/?$/, '/api/history') : undefined
}

export async function fetchHistory(url: string | undefined, fetcher: typeof fetch = fetch): Promise<History> {
  if (!url) throw new Error('No history service is set')
  return parseHistoryBody(await fetchJson(fetcher, url, RATE_TIMEOUT_MS))
}
