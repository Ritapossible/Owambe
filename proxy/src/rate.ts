/**
 * GET /api/rate → { ngnPerUsdc, usdPerUsdc, ngnChange24hPct, perUsdc, updatedAt, fetchedAt, ageMs, stale, source, attribution }
 *
 * One call to CoinGecko's simple price endpoint for USDC in naira, US dollars (the peg check) and the
 * currencies diaspora guests think in, each with its 24-hour change. The CoinGecko key lives only in this
 * function's environment (COINGECKO_API_KEY); it never reaches the app. Answers are cached for 30 s
 * per instance and at Vercel's edge, so a whole party stays far inside the Demo plan's 100 calls/min.
 * Each caller (by IP) may also ask at most `perIpPerMinute` times a minute, so nobody can run up the
 * function's usage by skipping the edge cache. That count lives in one function instance, so it is a
 * brake, not a hard quota: Vercel may run a few instances side by side.
 */
export type RateBody = {
  ngnPerUsdc: number;
  /** USDC's own price in US dollars: the app pauses when USDC drifts from $1. */
  usdPerUsdc?: number;
  /** The naira price of USDC's change over 24 hours, in percent. */
  ngnChange24hPct?: number;
  /** 1 USDC in each other currency CoinGecko answered sanely for (lower-case codes). */
  perUsdc?: Record<string, number>;
  /** When CoinGecko last updated the price (ms since epoch). */
  updatedAt: number;
  /** When this proxy fetched it (ms since epoch). */
  fetchedAt: number;
  /** How old the rate was when this proxy answered (ms). The app adds its own time since, so clocks never need to agree. */
  ageMs: number;
  /** True when CoinGecko failed and this is the last good rate. */
  stale: boolean;
  /** Only on a stale answer: why CoinGecko's fresh price couldn't be had (for example "CoinGecko answered 429"). */
  reason?: string;
  source: 'coingecko';
  attribution: string;
};

export type RateConfig = {
  apiKey: string | undefined;
  plan?: 'demo' | 'pro';
  fetch?: typeof fetch;
  now?: () => number;
  cacheMs?: number;
  /** How long a stale rate may still be served when CoinGecko is down. */
  maxStaleMs?: number;
  /** Requests one IP may make per minute before getting 429. */
  perIpPerMinute?: number;
};

/**
 * The naira prices accepted for 1 USDC; anything outside is a bad answer, not a price. Same numbers
 * as MIN_NGN_PER_USDC / MAX_NGN_PER_USDC in core/src/constants.ts (the proxy doesn't import core).
 */
export const MIN_NGN_PER_USDC = 500;
export const MAX_NGN_PER_USDC = 5_000;

/** Naira first; then US dollars (the peg) and the currencies guests from abroad think in. */
export const VS_CURRENCIES = ['ngn', 'usd', 'gbp', 'eur', 'cad', 'ghs', 'kes', 'zar'] as const;

const ATTRIBUTION = 'Data by CoinGecko (https://www.coingecko.com)';

export function coingeckoRequest(apiKey: string, plan: 'demo' | 'pro' = 'demo'): { url: string; headers: Record<string, string> } {
  const base = plan === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
  const header = plan === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key';
  return {
    url: `${base}/simple/price?ids=usd-coin&vs_currencies=${VS_CURRENCIES.join(',')}&include_24hr_change=true&include_last_updated_at=true`,
    headers: { accept: 'application/json', [header]: apiKey },
  };
}

/** Answers CoinGecko gives a key it won't take there (a paid key on the free host, or the other way round, or a key it stopped honouring). */
const KEY_REFUSED = [400, 401, 403];

/**
 * The configured plan first. A key refused there is tried on the other host, then without a key on
 * CoinGecko's public API, which serves these endpoints too (the edge cache keeps that to a few calls a
 * minute). A busy or failing CoinGecko (429, 5xx) is not retried elsewhere.
 */
export async function fetchCoingecko(
  doFetch: typeof fetch,
  requestFor: (apiKey: string, plan: 'demo' | 'pro') => { url: string; headers: Record<string, string> },
  apiKey: string,
  plan: 'demo' | 'pro' = 'demo',
): Promise<Response> {
  const keyless = requestFor(apiKey, 'demo');
  const tries = [
    requestFor(apiKey, plan),
    requestFor(apiKey, plan === 'pro' ? 'demo' : 'pro'),
    { url: keyless.url, headers: { accept: 'application/json' } },
  ];
  let status = 0;
  for (const { url, headers } of tries) {
    const res = await doFetch(url, { headers });
    if (res.ok) return res;
    status = res.status;
    if (!KEY_REFUSED.includes(status)) break;
  }
  throw new Error(`CoinGecko answered ${status}`);
}

export type ParsedPrice = {
  ngnPerUsdc: number;
  updatedAt: number;
  usdPerUsdc?: number;
  ngnChange24hPct?: number;
  perUsdc?: Record<string, number>;
};

export function parseCoingecko(json: unknown): ParsedPrice {
  const entry = (json as Record<string, Record<string, unknown>> | null)?.['usd-coin'];
  const ngn = Number(entry?.ngn);
  const updated = Number(entry?.last_updated_at);
  if (!Number.isFinite(ngn) || ngn <= 0) throw new Error('CoinGecko returned no USDC/NGN price');
  if (ngn < MIN_NGN_PER_USDC || ngn > MAX_NGN_PER_USDC) throw new Error(`CoinGecko returned an unlikely USDC/NGN price: ${ngn}`);
  const out: ParsedPrice = { ngnPerUsdc: ngn, updatedAt: Number.isFinite(updated) && updated > 0 ? updated * 1000 : Date.now() };
  // Everything beyond naira is optional: a missing or silly value is dropped, never a reason to fail.
  const usd = Number(entry?.usd);
  if (Number.isFinite(usd) && usd > 0.5 && usd < 1.5) out.usdPerUsdc = usd;
  const change = Number(entry?.ngn_24h_change);
  if (Number.isFinite(change) && Math.abs(change) < 100) out.ngnChange24hPct = change;
  const perUsdc: Record<string, number> = {};
  for (const code of VS_CURRENCIES) {
    if (code === 'ngn') continue;
    const v = Number(entry?.[code]);
    if (Number.isFinite(v) && v > 0 && v < 10_000) perUsdc[code] = v;
  }
  if (Object.keys(perUsdc).length) out.perUsdc = perUsdc;
  return out;
}

/** Why a stale rate is being served, in words safe to send to anyone (never the key or a URL). */
export function staleReason(message: string): string {
  const status = /CoinGecko answered (\d{3})/.exec(message);
  if (status) return `CoinGecko answered ${status[1]}`;
  if (message.includes('COINGECKO_API_KEY')) return 'Rate service is not configured';
  if (/unlikely|no USDC\/NGN price/.test(message)) return 'CoinGecko sent a price that looks wrong';
  return 'CoinGecko did not answer';
}

export function createRateHandler(cfg: RateConfig) {
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? Date.now;
  const cacheMs = cfg.cacheMs ?? 30_000;
  const maxStaleMs = cfg.maxStaleMs ?? 10 * 60_000;
  let cached: Omit<RateBody, 'stale' | 'ageMs'> | null = null;
  let inflight: Promise<Omit<RateBody, 'stale' | 'ageMs'>> | null = null;
  const perIp = cfg.perIpPerMinute ?? 60;
  const callers = new Map<string, { windowStart: number; count: number }>();

  /** Seconds to wait, or 0 when this caller may go ahead. Fixed one-minute windows per IP. */
  function waitFor(req: Request): number {
    const ip = (req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? 'unknown').split(',')[0]!.trim();
    const t = now();
    if (callers.size > 10_000) {
      for (const [key, c] of callers) if (t - c.windowStart >= 60_000) callers.delete(key);
    }
    const c = callers.get(ip);
    if (!c || t - c.windowStart >= 60_000) {
      callers.set(ip, { windowStart: t, count: 1 });
      return 0;
    }
    c.count += 1;
    return c.count > perIp ? Math.ceil((c.windowStart + 60_000 - t) / 1000) : 0;
  }

  async function refresh(): Promise<Omit<RateBody, 'stale' | 'ageMs'>> {
    if (!cfg.apiKey) throw new Error('COINGECKO_API_KEY is not set');
    const res = await fetchCoingecko(doFetch, coingeckoRequest, cfg.apiKey, cfg.plan);
    const price = parseCoingecko(await res.json());
    return { ...price, fetchedAt: now(), source: 'coingecko', attribution: ATTRIBUTION };
  }

  const json = (body: unknown, status: number, maxAge: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        'content-type': 'application/json',
        'cache-control': maxAge > 0 ? `public, s-maxage=${maxAge}, stale-while-revalidate=60` : 'no-store',
      },
    });

  const body = (stale: boolean): RateBody => ({ ...cached!, ageMs: Math.max(0, now() - cached!.fetchedAt), stale });

  return async function handle(req: Request): Promise<Response> {
    if (req.method !== 'GET') return json({ error: 'Use GET' }, 405, 0);
    const wait = waitFor(req);
    if (wait > 0) {
      const res = json({ error: 'Too many requests' }, 429, 0);
      res.headers.set('retry-after', String(wait));
      return res;
    }
    if (cached && now() - cached.fetchedAt < cacheMs) return json(body(false), 200, 30);
    try {
      inflight ??= refresh().finally(() => {
        inflight = null;
      });
      cached = await inflight;
      return json(body(false), 200, 30);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Rate unavailable';
      // Shows in Vercel's function logs, so a "last known" rate in the app can be traced to its cause.
      console.error(`rate refresh failed: ${message}`);
      if (cached && now() - cached.fetchedAt < maxStaleMs) return json({ ...body(true), reason: staleReason(message) }, 200, 0);
      return json(
        {
          error: message.includes('COINGECKO_API_KEY') ? 'Rate service is not configured' : 'Rate unavailable',
          reason: staleReason(message),
        },
        502,
        0,
      );
    }
  };
}
