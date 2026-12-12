/**
 * GET /api/history → { points: [[ms, ngnPerUsdc], …], low, high, changePct, fetchedAt, source, attribution }
 *
 * The naira price of USDC over the last 24 hours, from CoinGecko's market chart, thinned to about 48
 * points for a small chart on the celebrant's screen. Cached for 5 minutes per instance and at the
 * edge: the chart moves slowly, and a whole party costs CoinGecko a handful of calls an hour.
 */
import { MAX_NGN_PER_USDC, MIN_NGN_PER_USDC, staleReason } from './rate.js';

export type HistoryBody = {
  points: [number, number][];
  low: number;
  high: number;
  /** First point to last, in percent. */
  changePct: number;
  fetchedAt: number;
  source: 'coingecko';
  attribution: string;
};

export type HistoryConfig = {
  apiKey: string | undefined;
  plan?: 'demo' | 'pro';
  fetch?: typeof fetch;
  now?: () => number;
  cacheMs?: number;
  maxPoints?: number;
};

export function historyRequest(apiKey: string, plan: 'demo' | 'pro' = 'demo'): { url: string; headers: Record<string, string> } {
  const base = plan === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
  const header = plan === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key';
  return {
    url: `${base}/coins/usd-coin/market_chart?vs_currency=ngn&days=1`,
    headers: { accept: 'application/json', [header]: apiKey },
  };
}

/** Keeps sane points, oldest first, thinned evenly to at most `maxPoints` (always keeping the last). */
export function parseHistory(json: unknown, maxPoints = 48): Omit<HistoryBody, 'fetchedAt' | 'source' | 'attribution'> {
  const raw = (json as { prices?: unknown } | null)?.prices;
  const all = (Array.isArray(raw) ? raw : [])
    .map((p) => (Array.isArray(p) ? [Number(p[0]), Number(p[1])] : [NaN, NaN]) as [number, number])
    .filter(([t, v]) => Number.isFinite(t) && v >= MIN_NGN_PER_USDC && v <= MAX_NGN_PER_USDC)
    .sort((a, b) => a[0] - b[0]);
  if (all.length < 2) throw new Error('CoinGecko returned no naira history');
  const step = Math.max(1, Math.ceil(all.length / maxPoints));
  const points = all.filter((_, i) => i % step === 0);
  if (points[points.length - 1] !== all[all.length - 1]) points.push(all[all.length - 1]!);
  const values = points.map(([, v]) => v);
  const first = values[0]!;
  const last = values[values.length - 1]!;
  return {
    points: points.map(([t, v]) => [t, Math.round(v * 100) / 100]),
    low: Math.min(...values),
    high: Math.max(...values),
    changePct: ((last - first) / first) * 100,
  };
}

export function createHistoryHandler(cfg: HistoryConfig) {
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? Date.now;
  const cacheMs = cfg.cacheMs ?? 5 * 60_000;
  let cached: HistoryBody | null = null;
  let inflight: Promise<HistoryBody> | null = null;

  const json = (body: unknown, status: number, maxAge: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        'content-type': 'application/json',
        'cache-control': maxAge > 0 ? `public, s-maxage=${maxAge}, stale-while-revalidate=300` : 'no-store',
      },
    });

  /**
   * The configured plan first. A key refused there (400/401/403: a paid key sent to the free host, or the
   * other way round) is tried on the other host, then without a key on CoinGecko's public API, which
   * serves this chart too. Five-minute caching keeps the keyless fallback to a few calls an hour.
   */
  async function fetchChart(apiKey: string, plan: 'demo' | 'pro'): Promise<Response> {
    const tries: { url: string; headers: Record<string, string> }[] = [
      historyRequest(apiKey, plan),
      historyRequest(apiKey, plan === 'pro' ? 'demo' : 'pro'),
      { url: historyRequest(apiKey, 'demo').url, headers: { accept: 'application/json' } },
    ];
    let status = 0;
    for (const { url, headers } of tries) {
      const res = await doFetch(url, { headers });
      if (res.ok) return res;
      status = res.status;
      if (![400, 401, 403].includes(status)) break;
    }
    throw new Error(`CoinGecko answered ${status}`);
  }

  async function refresh(): Promise<HistoryBody> {
    if (!cfg.apiKey) throw new Error('COINGECKO_API_KEY is not set');
    const res = await fetchChart(cfg.apiKey, cfg.plan ?? 'demo');
    return {
      ...parseHistory(await res.json(), cfg.maxPoints),
      fetchedAt: now(),
      source: 'coingecko',
      attribution: 'Data by CoinGecko (https://www.coingecko.com)',
    };
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method !== 'GET') return json({ error: 'Use GET' }, 405, 0);
    if (cached && now() - cached.fetchedAt < cacheMs) return json(cached, 200, 300);
    try {
      inflight ??= refresh().finally(() => {
        inflight = null;
      });
      cached = await inflight;
      return json(cached, 200, 300);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`history refresh failed: ${message}`);
      // An old chart is still a fair picture of the day; serve it rather than nothing.
      if (cached) return json(cached, 200, 0);
      // The cause in safe words (a status code, never the key or a URL), as /api/rate gives it.
      const reason = message.includes('no naira history') ? 'CoinGecko sent no naira history' : staleReason(message);
      return json({ error: 'History unavailable', reason }, 502, 0);
    }
  };
}
