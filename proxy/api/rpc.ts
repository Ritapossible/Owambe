import { createRpcHandler, upstreamsFromEnv } from '../src/rpc.js';

const handle = createRpcHandler({ upstreams: upstreamsFromEnv(process.env.SOLANA_RPC_URLS) });

export function POST(request: Request): Promise<Response> {
  return handle(request);
}
