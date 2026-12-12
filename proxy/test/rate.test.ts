import { describe, expect, it, vi } from 'vitest';
import { coingeckoRequest, createRateHandler, parseCoingecko, staleReason } from '../src/rate.js';

const ok = (ngn: number) => new Response(JSON.stringify({ 'usd-coin': { ngn, last_updated_at: 1_765_411_200 } }), { status: 200 });
const get = () => new Request('https://x.test/api/rate');

describe('rate proxy', () => {
  it('sends the demo key as a header, never in the URL', () => {
    const r = coingeckoRequest('secret', 'demo');
    expect(r.url).not.toContain('secret');
    expect(r.headers['x-cg-demo-api-key']).toBe('secret');
    expect(r.url).toContain('ids=usd-coin&vs_currencies=ngn,usd,gbp');
    expect(coingeckoRequest('s', 'pro').url).toMatch(/^https:\/\/pro-api\.coingecko\.com/);
  });

  it('returns the rate with attribution and caches for 30 s', async () => {
    let t = 1_000_000;
    const f = vi.fn(async () => ok(1450.5));
    const handle = createRateHandler({ apiKey: 'k', fetch: f as never, now: () => t });
    const body = await (await handle(get())).json();
    expect(body).toMatchObject({ ngnPerUsdc: 1450.5, updatedAt: 1_765_411_200_000, stale: false, source: 'coingecko' });
    expect(body.attribution).toContain('CoinGecko');
    t += 10_000;
    await handle(get());
    expect(f).toHaveBeenCalledTimes(1);
    t += 25_000;
    await handle(get());
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('shares one upstream call between simultaneous requests', async () => {
    const f = vi.fn(async () => ok(1450));
    const handle = createRateHandler({ apiKey: 'k', fetch: f as never });
    await Promise.all([handle(get()), handle(get()), handle(get())]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('serves the last good rate as stale when CoinGecko fails', async () => {
    let t = 0;
    let fail = false;
    const f = vi.fn(async () => (fail ? new Response('busy', { status: 429 }) : ok(1450)));
    const handle = createRateHandler({ apiKey: 'k', fetch: f as never, now: () => t });
    await handle(get());
    fail = true;
    t += 60_000;
    const body = await (await handle(get())).json();
    expect(body).toMatchObject({ ngnPerUsdc: 1450, stale: true, reason: 'CoinGecko answered 429' });
    expect(body.ageMs).toBeGreaterThan(0);
    t += 20 * 60_000;
    expect((await handle(get())).status).toBe(502);
  });

  it('does not leak configuration details', async () => {
    const handle = createRateHandler({ apiKey: undefined, fetch: vi.fn() as never });
    const res = await handle(get());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Rate service is not configured', reason: 'Rate service is not configured' });
  });

  it('tries the other CoinGecko host, then the keyless public API, when the key is refused', async () => {
    const seen: string[] = [];
    const f = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      seen.push(`${new URL(url).host} ${Object.keys(init.headers).find((h) => h.startsWith('x-cg')) ?? 'no key'}`);
      return seen.length < 3 ? new Response('', { status: 401 }) : ok(1450);
    });
    const res = await createRateHandler({ apiKey: 'secret-key', fetch: f as never })(get());
    expect((await res.json()).ngnPerUsdc).toBe(1450);
    expect(seen).toEqual(['api.coingecko.com x-cg-demo-api-key', 'pro-api.coingecko.com x-cg-pro-api-key', 'api.coingecko.com no key']);
  });

  it('says why in safe words when there is no rate at all', async () => {
    const f = vi.fn(async () => new Response('', { status: 403 }));
    const res = await createRateHandler({ apiKey: 'secret-key', fetch: f as never })(get());
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'Rate unavailable', reason: 'CoinGecko answered 403' });
    expect(text).not.toContain('secret-key');
  });

  it('rejects malformed CoinGecko answers', () => {
    expect(() => parseCoingecko({})).toThrow();
    expect(() => parseCoingecko({ 'usd-coin': { ngn: 0 } })).toThrow();
  });

  it('refuses a naira price far outside what the naira trades at, and keeps serving the last good one', async () => {
    expect(() => parseCoingecko({ 'usd-coin': { ngn: 1.45 } })).toThrow(/unlikely/);
    expect(() => parseCoingecko({ 'usd-coin': { ngn: 145_000 } })).toThrow(/unlikely/);
    let t = 0;
    let ngn = 1450;
    const f = vi.fn(async () => ok(ngn));
    const handle = createRateHandler({ apiKey: 'k', fetch: f as never, now: () => t });
    await handle(get());
    ngn = 1.45;
    t += 60_000;
    expect(await (await handle(get())).json()).toMatchObject({ ngnPerUsdc: 1450, stale: true });
  });

  it('caps each caller at 60 requests a minute, with Retry-After', async () => {
    let t = 0;
    const f = vi.fn(async () => ok(1450));
    const handle = createRateHandler({ apiKey: 'k', fetch: f as never, now: () => t });
    const from = (ip: string) => new Request('https://x.test/api/rate?bust=' + t, { headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` } });
    for (let i = 0; i < 60; i += 1) expect((await handle(from('1.2.3.4'))).status).toBe(200);
    t += 15_000;
    const limited = await handle(from('1.2.3.4'));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('45');
    expect(limited.headers.get('cache-control')).toBe('no-store');
    expect((await handle(from('5.6.7.8'))).status).toBe(200); // other guests are unaffected
    t += 45_000;
    expect((await handle(from('1.2.3.4'))).status).toBe(200); // a new minute
    expect(f.mock.calls.length).toBeLessThanOrEqual(3); // CoinGecko itself is still behind the 30 s cache
  });

  it('explains a stale rate without leaking the key or an address', () => {
    expect(staleReason('CoinGecko answered 401')).toBe('CoinGecko answered 401');
    expect(staleReason('COINGECKO_API_KEY is not set')).toBe('Rate service is not configured');
    expect(staleReason('CoinGecko returned an unlikely USDC/NGN price: 9')).toBe('CoinGecko sent a price that looks wrong');
    expect(staleReason('fetch failed https://api.coingecko.com/?x-cg-demo-api-key=secret')).toBe('CoinGecko did not answer');
  });
});

describe('more from the same CoinGecko call', () => {
  const full = {
    'usd-coin': {
      ngn: 1368.25,
      ngn_24h_change: -0.044,
      usd: 0.9999,
      gbp: 0.7731,
      eur: 0.9271,
      ghs: 11.86,
      kes: 'oops',
      zar: -3,
      last_updated_at: 1_797_071_989,
    },
  };

  it('keeps the dollar peg, the 24-hour change and every sane other currency', () => {
    const p = parseCoingecko(full);
    expect(p).toMatchObject({ ngnPerUsdc: 1368.25, usdPerUsdc: 0.9999, ngnChange24hPct: -0.044 });
    expect(p.perUsdc).toEqual({ usd: 0.9999, gbp: 0.7731, eur: 0.9271, ghs: 11.86 });
  });

  it('still answers with naira alone when the extras are missing', () => {
    const p = parseCoingecko({ 'usd-coin': { ngn: 1400 } });
    expect(p.ngnPerUsdc).toBe(1400);
    expect(p.usdPerUsdc).toBeUndefined();
    expect(p.perUsdc).toBeUndefined();
  });

  it('passes the extras through the handler', async () => {
    const handle = createRateHandler({ apiKey: 'k', fetch: (async () => new Response(JSON.stringify(full))) as never });
    const body = await (await handle(get())).json();
    expect(body).toMatchObject({ usdPerUsdc: 0.9999, perUsdc: { gbp: 0.7731 } });
  });
});
