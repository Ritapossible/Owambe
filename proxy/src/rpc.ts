/**
 * POST /api/rpc → forwards one Solana JSON-RPC request to devnet and returns its answer.
 *
 * This is the app's backup road to devnet. Some phones can't look up api.devnet.solana.com (a VPN's
 * DNS, a carrier that drops it), yet still reach this proxy, which already serves the naira rate. So
 * the app tries devnet directly first and comes here only when that fails.
 *
 * It is not an open RPC: only the methods the app uses get through, one request per call (no
 * batches), with a size cap and a per-IP brake. The upstream list can be set with SOLANA_RPC_URLS
 * (comma separated), so a keyed RPC address can live here without ever reaching the app.
 */
export type RpcConfig = {
  upstreams?: string[];
  fetch?: typeof fetch;
  now?: () => number;
  /** Longest one upstream may take before the next is tried. */
  timeoutMs?: number;
  /** Requests one IP may make per minute before getting 429. */
  perIpPerMinute?: number;
  /** Largest request body accepted, in bytes. */
  maxBodyBytes?: number;
};

export const DEFAULT_UPSTREAMS = ['https://api.devnet.solana.com', 'https://solana-devnet.api.onfinality.io/public'];

/** Everything the app calls, plus a few read-only methods that are handy when checking by hand. */
export const ALLOWED_METHODS = new Set([
  'getAccountInfo',
  'getBalance',
  'getBlockHeight',
  'getEpochInfo',
  'getFeeForMessage',
  'getGenesisHash',
  'getHealth',
  'getLatestBlockhash',
  'getMinimumBalanceForRentExemption',
  'getMultipleAccounts',
  'getSignaturesForAddress',
  'getSignatureStatuses',
  'getSlot',
  'getTokenAccountBalance',
  'getTransaction',
  'getVersion',
  'isBlockhashValid',
  'sendTransaction',
  'simulateTransaction',
]);

export function upstreamsFromEnv(value: string | undefined): string[] {
  const list = (value ?? '')
    .split(',')
    .map((url) => url.trim())
    .filter((url) => /^https:\/\//.test(url));
  return list.length ? list : DEFAULT_UPSTREAMS;
}

export function createRpcHandler(cfg: RpcConfig = {}) {
  const upstreams = cfg.upstreams?.length ? cfg.upstreams : DEFAULT_UPSTREAMS;
  const doFetch = cfg.fetch ?? fetch;
  const now = cfg.now ?? Date.now;
  const timeoutMs = cfg.timeoutMs ?? 6_000;
  const perIp = cfg.perIpPerMinute ?? 600;
  const maxBodyBytes = cfg.maxBodyBytes ?? 64 * 1024;
  const callers = new Map<string, { windowStart: number; count: number }>();
  let preferred = 0;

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

  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });

  const rpcError = (id: unknown, code: number, message: string, status: number) =>
    json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, status);

  return async function handle(req: Request): Promise<Response> {
    if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
    const wait = waitFor(req);
    if (wait > 0) {
      const res = json({ error: 'Too many requests' }, 429);
      res.headers.set('retry-after', String(wait));
      return res;
    }
    const text = await req.text();
    if (text.length > maxBodyBytes) return rpcError(null, -32600, 'Request too large', 413);
    let payload: { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
    try {
      payload = JSON.parse(text);
    } catch {
      return rpcError(null, -32700, 'Parse error', 400);
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return rpcError(null, -32600, 'Send one request at a time', 400);
    }
    if (typeof payload.method !== 'string' || !ALLOWED_METHODS.has(payload.method)) {
      return rpcError(payload.id, -32601, 'Method not available here', 400);
    }
    const body = JSON.stringify({ jsonrpc: '2.0', id: payload.id ?? null, method: payload.method, params: payload.params ?? [] });

    for (let step = 0; step < upstreams.length; step++) {
      const index = (preferred + step) % upstreams.length;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await doFetch(upstreams[index]!, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body,
          signal: controller.signal,
        });
        // Solana answers every real request, errors included, with HTTP 200. Anything else (429 busy, 5xx,
        // or a 4xx such as a provider that stopped serving devnet) is that upstream failing: try the next,
        // and never make it the preferred one.
        if (!res.ok) continue;
        preferred = index;
        return new Response(await res.text(), {
          status: res.status,
          headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        });
      } catch {
        // No answer in time, or no connection: try the next upstream.
      } finally {
        clearTimeout(timer);
      }
    }
    return rpcError(payload.id, -32000, 'Solana devnet did not answer', 502);
  };
}
