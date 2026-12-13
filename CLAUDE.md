# Owambe — project notes for coding sessions

Owambe lets guests at a Nigerian party "spray" the celebrant in USDC by flicking their phone.
Each flick sends one note (default ₦1,000) priced in naira with CoinGecko at that moment.
Entry for the Long Tail hackathon, **Seeker Mobile Apps track** (CoinGecko API x Superteam Earn).
**Deadline: 15 December 2026, 23:59 UTC** (target: submitted by 17:00 UTC on 15 Dec).

Read `docs/PLAN.md` (schedule and scope), `docs/ARCHITECTURE.md` (how it fits) and
`docs/DECISIONS.md` (what is settled and why) before changing anything structural.

## Hard rules

- **No server ever holds money or keys.** The pouch is a USDC account owned by a keypair generated on
  the guest's phone; the guest's one approval moves the pouch amount into it, and *End spraying* sends what
  is left straight back. (Until 13 Dec 2026 it was an SPL `approve`; Phantom blocks those, see docs/DECISIONS.md.)
- **The CoinGecko key never ships in the APK and is never committed.** Only `proxy/` reads it, from
  the environment. `.env.example` files carry placeholders only. Leaked keys disqualify the entry.
- **CoinGecko attribution** ("Data by CoinGecko") wherever a CoinGecko number is shown.
- **Flicks do nothing** until the celebrant's party code is scanned, while the spray button is not held,
  or when the next note would exceed what is left in the pouch.
- **Every note carries a unique memo** (`owambe:1:n:<partyId>:<noteNo>:<naira>:<rate>[:<name>]`, see `core/src/memo.ts`), otherwise two
  identical notes in one blockhash window are dropped as duplicates.
- **Prices round down** to USDC base units (6 decimals). Never over-send.
- **Memos go to SPL Memo v2** (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) via `memoIx()` in `core/src/tx.ts`.
  `@solana-program/memo` 0.16 defaults to a newer program address that devnet and mainnet don't run.
- Use `@solana/kit` (v8) and `@solana-program/*`. Do not add `@solana/web3.js` v1. Do not mix them.
- Mobile Wallet Adapter needs an Android **development build**; it does not run in Expo Go.
- Network: **devnet**. Devnet USDC mint: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` (6 decimals).
- Out of scope until everything else ships: NFC, a party directory, tokens other than USDC, SGT badge.

## Layout

| Path | What |
| --- | --- |
| `core/` | Pure TypeScript: pricing, memo, pouch and note transaction builders, on-phone signing, celebrant feed reader, flick detector. Shared by app, scripts and tests. |
| `proxy/` | Vercel function `GET /api/rate` → `{ ngnPerUsdc, updatedAt, fetchedAt, ageMs, stale, source, attribution }`, 30 s cache. |
| `proxy/public/` | The Owambe home page and logo, served as static files by the same Vercel project. No build step. |
| `scripts/` | `devnet-allowance.ts`: proves fill pouch → notes → empty pouch refuses → end (USDC and SOL back) on devnet. |
| `app/` | Expo app from the Solana Mobile `expo-kit-minimal` template. Its own npm project (not a workspace); imports `@owambe/core` via `file:../core`, and `metro.config.js` resolves core's packages from `app/node_modules`. |
| `app/features/host/` | Celebrant: start party (one approval), QR code, live total read from chain, top sprayers. |
| `app/features/guest/` | Guest: scan or paste code, fill pouch (one approval), spray by flick or tap with the pouch key, end (unsprayed USDC and fee SOL back with no wallet pop-up, delete key). `sprayer.ts` enforces the guards with in-flight notes counted. |
| `app/features/rate/` | CoinGecko rate via the proxy, with attribution shown wherever a naira price appears. |
| `docs/` | Plan, architecture, decisions. |

## Commands

```bash
npm install            # from the repo root (npm workspaces)
npm test               # vitest: core + proxy (core tests run the real SPL Token program in LiteSVM)
npm run typecheck      # tsc --noEmit across workspaces
npm run devnet:allowance   # needs a funded devnet keypair, see scripts/README.md

cd app
npm install            # separate from the root install
npx tsc --noEmit && npm run lint:check && npm run format:check && npm test
npx expo export --platform android   # bundles the JS; catches Metro resolution problems without an Android SDK
npm run android        # dev build on a device or emulator (needs the Android SDK)
```

App tests mock Expo native modules in `app/test/native-mocks.ts`; they don't load outside a device.

## Conventions

- TypeScript strict. Amounts on chain are `bigint` base units; naira values are integers.
- Keep business logic in `core/` with tests; the app stays thin.
- Run `npm test` and `npm run typecheck` before every push.
- Commit messages: imperative, short subject. Commits are authored as Rita (her GitHub noreply address, `git config user.name Rita`, `user.email 124313160+Ritapossible@users.noreply.github.com`), with no co-author lines.
