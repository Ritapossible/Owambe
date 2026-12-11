# Rate proxy

One Vercel function, `GET /api/rate`, that returns the USDC price in naira from CoinGecko:

```json
{ "ngnPerUsdc": 1452.31, "updatedAt": 1765411200000, "fetchedAt": 1765411212000, "stale": false,
  "source": "coingecko", "attribution": "Data by CoinGecko (https://www.coingecko.com)" }
```

- The CoinGecko key stays here (`COINGECKO_API_KEY`); the app never sees it.
- Cached 30 s per instance and at the edge; if CoinGecko fails, the last good rate (≤ 10 min old) is served with `"stale": true`.

## Deploy

1. In Vercel, import this repo and set **Root Directory** to `proxy`.
2. Add `COINGECKO_API_KEY` (and `COINGECKO_PLAN=pro` if you have the Analyst plan) under Environment Variables.
3. Deploy, then open `https://<your-project>.vercel.app/api/rate`.
