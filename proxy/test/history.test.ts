import { describe, expect, it, vi } from 'vitest';
import { createHistoryHandler, historyRequest, parseHistory } from '../src/history.js';

const prices = (n: number) => ({ prices: Array.from({ length: n }, (_, i) => [1_000 + i * 300_000, 1360 + i * 0.1]) });

describe('naira history', () => {
  it('asks CoinGecko for 24 hours of USDC in naira, key in a header', () => {
    const r = historyRequest('secret');
    expect(r.url).toContain('/coins/usd-coin/market_chart?vs_currency=ngn&days=1');
    expect(r.url).not.toContain('secret');
    expect(r.headers['x-cg-demo-api-key']).toBe('secret');
  });

  it('thins 289 points to about 48, oldest first, keeping the latest', () => {
    const h = parseHistory(prices(289));
    expect(h.points.length).toBeLessThanOrEqual(50);
    expect(h.points[0]![0]).toBe(1_000);
    expect(h.points.at(-1)).toEqual([1_000 + 288 * 300_000, 1388.8]);
    expect(h.low).toBe(1360);
    expect(h.changePct).toBeCloseTo((28.8 / 1360) * 100, 5);
  });

  it('drops impossible prices and refuses an empty answer', () => {
    const h = parseHistory({ prices: [[1, 1400], [2, 99_999], [3, 'x'], [4, 1410]] });
    expect(h.points).toEqual([[1, 1400], [4, 1410]]);
    expect(() => parseHistory({ prices: [] })).toThrow();
  });

  it('caches for 5 minutes and serves the last chart if CoinGecko fails', async () => {
    let t = 0;
    let fail = false;
    const f = vi.fn(async () => (fail ? new Response('', { status: 429 }) : new Response(JSON.stringify(prices(10)))));
    const handle = createHistoryHandler({ apiKey: 'k', fetch: f as never, now: () => t });
    const get = () => new Request('https://x.test/api/history');
    expect((await handle(get())).status).toBe(200);
    t += 60_000;
    await handle(get());
    expect(f).toHaveBeenCalledTimes(1);
    t += 5 * 60_000;
    fail = true;
    const res = await handle(get());
    expect(res.status).toBe(200);
    expect((await res.json()).points).toHaveLength(10);
  });

  it('tries the other CoinGecko host, then the keyless public API, when the key is refused', async () => {
    const seen: string[] = [];
    const f = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      seen.push(`${new URL(url).host} ${Object.keys(init.headers).find((h) => h.startsWith('x-cg')) ?? 'no key'}`);
      return seen.length < 3 ? new Response('', { status: 400 }) : new Response(JSON.stringify(prices(5)));
    });
    const res = await createHistoryHandler({ apiKey: 'k', fetch: f as never })(new Request('https://x.test/api/history'));
    expect(res.status).toBe(200);
    expect(seen).toEqual([
      'api.coingecko.com x-cg-demo-api-key',
      'pro-api.coingecko.com x-cg-pro-api-key',
      'api.coingecko.com no key',
    ]);
  });

  it('does not retry elsewhere when CoinGecko is just busy', async () => {
    const f = vi.fn(async () => new Response('', { status: 429 }));
    const res = await createHistoryHandler({ apiKey: 'k', fetch: f as never })(new Request('https://x.test/api/history'));
    expect(await res.json()).toMatchObject({ reason: 'CoinGecko answered 429' });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('says why in safe words when there is no chart to fall back on', async () => {
    const f = vi.fn(async () => new Response('', { status: 401 }));
    const res = await createHistoryHandler({ apiKey: 'secret-key', fetch: f as never })(new Request('https://x.test/api/history'));
    expect(res.status).toBe(502);
    const body = await res.text();
    expect(JSON.parse(body)).toEqual({ error: 'History unavailable', reason: 'CoinGecko answered 401' });
    expect(body).not.toContain('secret-key');
  });
});
