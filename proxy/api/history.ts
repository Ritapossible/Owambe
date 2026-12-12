import { createHistoryHandler } from '../src/history.js';

const handle = createHistoryHandler({
  apiKey: process.env.COINGECKO_API_KEY,
  plan: process.env.COINGECKO_PLAN === 'pro' ? 'pro' : 'demo',
});

export function GET(request: Request): Promise<Response> {
  return handle(request);
}
