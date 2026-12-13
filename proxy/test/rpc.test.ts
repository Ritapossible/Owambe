import { describe, expect, it, vi } from 'vitest';
import { createRpcHandler, DEFAULT_UPSTREAMS, upstreamsFromEnv } from '../src/rpc.js';

const post = (body: unknown, ip = '1.2.3.4') =>
  new Request('https://x.test/api/rpc', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const answer = (result: unknown, status = 200) => new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }), { status });
const call = (method: string) => ({ jsonrpc: '2.0', id: 1, method, params: [] });

describe('rpc relay', () => {
  it('forwards an allowed method to devnet and returns its answer', async () => {
    const f = vi.fn(async () => answer('EtWTRABZ'));
    const handle = createRpcHandler({ fetch: f as never });
    const res = await handle(post(call('getGenesisHash')));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ result: 'EtWTRABZ' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(DEFAULT_UPSTREAMS[0]);
    expect(JSON.parse(String(init.body))).toEqual(call('getGenesisHash'));
  });

  it('refuses methods the app does not use, batches, and GET', async () => {
    const f = vi.fn();
    const handle = createRpcHandler({ fetch: f as never });
    expect((await handle(post(call('requestAirdrop')))).status).toBe(400);
    expect((await handle(post([call('getBalance')]))).status).toBe(400);
    expect((await handle(post('{not json'))).status).toBe(400);
    expect((await handle(new Request('https://x.test/api/rpc'))).status).toBe(405);
    expect(f).not.toHaveBeenCalled();
  });

  it('refuses a request that is too large', async () => {
    const handle = createRpcHandler({ fetch: vi.fn() as never, maxBodyBytes: 100 });
    const res = await handle(post({ ...call('sendTransaction'), params: ['x'.repeat(200)] }));
    expect(res.status).toBe(413);
  });

  it('moves to the next upstream when one fails, and remembers the one that worked', async () => {
    const f = vi.fn(async (url: string) => {
      if (url === 'https://a.test') throw new Error('fetch failed');
      return answer(42);
    });
    const handle = createRpcHandler({ fetch: f as never, upstreams: ['https://a.test', 'https://b.test'] });
    expect(await (await handle(post(call('getSlot')))).json()).toMatchObject({ result: 42 });
    await handle(post(call('getSlot')));
    expect(f.mock.calls.map((c) => c[0])).toEqual(['https://a.test', 'https://b.test', 'https://b.test']);
  });

  it('skips a busy upstream but passes real answers through', async () => {
    const f = vi.fn(async (url: string) => (url === 'https://a.test' ? new Response('busy', { status: 429 }) : answer(1)));
    const handle = createRpcHandler({ fetch: f as never, upstreams: ['https://a.test', 'https://b.test'] });
    expect((await handle(post(call('getSlot')))).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('skips an upstream that answers a 4xx (a provider that stopped serving devnet) and never prefers it', async () => {
    const f = vi.fn(async (url: string) =>
      url === 'https://a.test'
        ? new Response('busy', { status: 429 })
        : url === 'https://b.test'
          ? new Response('{"error":"not on free plan"}', { status: 400 })
          : answer(7),
    );
    const handle = createRpcHandler({ fetch: f as never, upstreams: ['https://a.test', 'https://b.test', 'https://c.test'] });
    expect(await (await handle(post(call('getSlot')))).json()).toMatchObject({ result: 7 });
    await handle(post(call('getSlot')));
    expect(f.mock.calls.map((c) => c[0])).toEqual(['https://a.test', 'https://b.test', 'https://c.test', 'https://c.test']);
  });

  it('answers 502 with a JSON-RPC error when no upstream answers', async () => {
    const handle = createRpcHandler({ fetch: vi.fn(async () => { throw new Error('down'); }) as never });
    const res = await handle(post(call('getSlot')));
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ id: 1, error: { code: -32000 } });
  });

  it('limits each IP per minute', async () => {
    const handle = createRpcHandler({ fetch: vi.fn(async () => answer(1)) as never, perIpPerMinute: 2, now: () => 0 });
    await handle(post(call('getSlot')));
    await handle(post(call('getSlot')));
    const res = await handle(post(call('getSlot')));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect((await handle(post(call('getSlot'), '5.6.7.8'))).status).toBe(200);
  });

  it('reads upstreams from the environment, https only', () => {
    expect(upstreamsFromEnv(undefined)).toEqual(DEFAULT_UPSTREAMS);
    expect(upstreamsFromEnv('https://a.test, http://b.test ,https://c.test')).toEqual(['https://a.test', 'https://c.test']);
  });
});
