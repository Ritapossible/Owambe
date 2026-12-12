# Rate proxy and website

The Owambe home page (`public/`, plain HTML with no build step) and one Vercel function,
`GET /api/rate`, that returns the USDC price in naira from CoinGecko (plus its price in USD, GBP, EUR, CAD,
GHS, KES and ZAR, and the naira's 24-hour change, from the same call), and `GET /api/history`, the naira
price of USDC over the last 24 hours for the celebrant's chart:

```json
{ "ngnPerUsdc": 1452.31, "updatedAt": 1765411200000, "fetchedAt": 1765411212000, "stale": false,
  "source": "coingecko", "attribution": "Data by CoinGecko (https://www.coingecko.com)" }
```

- The CoinGecko key stays here (`COINGECKO_API_KEY`); the app never sees it.
- Cached 30 s per instance and at the edge; if CoinGecko fails, the last good rate (≤ 10 min old) is served with `"stale": true`.
- A CoinGecko price outside ₦500 to ₦5,000 per USDC is refused like a failed call (the last good rate is served instead).
- Each IP may call 60 times a minute, then gets `429` with `Retry-After`. The count lives in one function instance, so it is a brake rather than a hard quota.

## Deploy

1. In Vercel, import this repo and set **Root Directory** to `proxy`.
2. Add `COINGECKO_API_KEY` (and `COINGECKO_PLAN=pro` if you have the Analyst plan) under Environment Variables.
3. Deploy, then open `https://<your-project>.vercel.app/api/rate`.

## Website

`public/index.html` is the landing page, with the logo (`logo.svg`, also the favicon), home-screen
icons and a link-preview image. It reads the live rate from `/api/rate`, and its download buttons link
to `releases/latest/download/owambe.apk`, which CI republishes on every green build of main. To show the demo video, put its YouTube id in
`VIDEO_ID` near the top of the page's script.
