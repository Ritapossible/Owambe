/**
 * GET /api/rate → { ngnPerUsdc, updatedAt, fetchedAt, ageMs, stale, source, attribution }
 *
 * Calls CoinGecko's simple price endpoint for USDC in naira. The CoinGecko key lives only in this
 * function's environment (COINGECKO_API_KEY); it never reaches the app. Answers are cached for 30 s
 * per instance and at Vercel's edge, so a whole party stays far inside the Demo plan's 100 calls/min.
 */
export type RateBody = {
  ngnPerUsdc: number;
  /** When CoinGecko last updated the price (ms since epoch). */
  updatedAt: number;
  /** When this proxy fetched it (ms since epoch). */
  fetchedAt: number;
  /** How old the rate was when this proxy answered (ms). The app adds its own time since, so clocks never need to agree. */
  ageMs: number;
  /** True when CoinGecko failed and this is the last good rate. */
  stale: boolean;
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
};

const ATTRIBUTION = 'Data by CoinGecko (https://www.coingecko.com)';

export function coingeckoRequest(apiKey: string, plan: 'demo' | 'pro' = 'demo'): { url: string; headers: Record<string, string> } {
  const base = plan === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
  const header = plan === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key';
  return {
    url: `${base}/simple/price?ids=usd-coin&vs_currencies=ngn&include_last_updated_at=true`,
    headers: { accept: 'application/json', [header]: apiKey },
  };
}

export function parseCoingecko(json: unknown): { ngnPerUsdc: number; updatedAt: number } {
  const entry = (json as Record<string, { ngn?: unknown; last_updated_at?: unknown }> | null)?.['usd-coin'];
  const ngn = Number(entry?.ngn);
  const updated = Number(entry?.last_updated_at);
  if (!Number.isFinite(ngn) || ngn <= 0) throw new Error('CoinGecko returned no USDC/NGN price');
  return { ngnPerUsdc: ngn, updatedAt: Number.isFinite(updated) && updated > 0 ? updated * 1000 : Date.now() };
}

export function createRateHandler(cfg: RateConfig) {
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? Date.now;
  const cacheMs = cfg.cacheMs ?? 30_000;
  const maxStaleMs = cfg.maxStaleMs ?? 10 * 60_000;
  let cached: Omit<RateBody, 'stale' | 'ageMs'> | null = null;
  let inflight: Promise<Omit<RateBody, 'stale' | 'ageMs'>> | null = null;

  async function refresh(): Promise<Omit<RateBody, 'stale' | 'ageMs'>> {
    if (!cfg.apiKey) throw new Error('COINGECKO_API_KEY is not set');
    const { url, headers } = coingeckoRequest(cfg.apiKey, cfg.plan);
    const res = await doFetch(url, { headers });
    if (!res.ok) throw new Error(`CoinGecko answered ${res.status}`);
    const { ngnPerUsdc, updatedAt } = parseCoingecko(await res.json());
    return { ngnPerUsdc, updatedAt, fetchedAt: now(), source: 'coingecko', attribution: ATTRIBUTION };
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
    if (cached && now() - cached.fetchedAt < cacheMs) return json(body(false), 200, 30);
    try {
      inflight ??= refresh().finally(() => {
        inflight = null;
      });
      cached = await inflight;
      return json(body(false), 200, 30);
    } catch (err) {
      if (cached && now() - cached.fetchedAt < maxStaleMs) return json(body(true), 200, 0);
      const message = err instanceof Error ? err.message : 'Rate unavailable';
      return json({ error: message.includes('COINGECKO_API_KEY') ? 'Rate service is not configured' : 'Rate unavailable' }, 502, 0);
    }
  };
}
