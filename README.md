# Owambe

Spray your celebrant the way you always have, with a flick, in USDC.

At a Nigerian party (an *owambe*), guests "spray" the celebrant with naira notes on the dance floor. Owambe
keeps the gesture and moves the money on chain: a guest fills a capped **spray pouch** with one wallet
approval, and after that every flick of the phone sends one naira-priced note of USDC straight from the
guest's own wallet to the celebrant's. The celebrant's phone shows the total climbing as notes land.

The guest pays from their own Solana wallet, each note is priced with CoinGecko at that moment, and the
celebrant receives USDC directly. There is no card, no app balance and no planner or server holding the money.

**Status:** in development for the Long Tail hackathon, Seeker Mobile Apps track. Runs on Solana **devnet**
with test USDC. See [docs/PLAN.md](docs/PLAN.md).

## How it works

1. **Celebrant** opens Owambe, connects their wallet and taps *Start the party* (one approval that makes sure
   their wallet can receive USDC). Owambe shows a party QR code.
2. **Guest** scans the code (or pastes it), picks a pouch (say ₦10,000) and a note size (say ₦1,000), and
   approves **one** transaction. It does three things:
   - lets a key created on the guest's phone spend **up to the pouch amount, and no more**, from the guest's
     USDC account (an SPL Token `approveChecked` allowance; the token program enforces the cap),
   - gives that phone key 0.002 SOL for note fees,
   - creates the celebrant's USDC account if it doesn't exist yet.
3. The guest **holds the spray button and flicks** the phone (or switches on tap mode). Each flick sends one
   note to the celebrant, signed by the phone key, with no wallet pop-up. The phone refuses to send a note
   past the pouch, while the button isn't held, faster than one every 350 ms, or with a naira rate older than
   five minutes. On the celebrant's phone each note flutters down the screen as it lands, with a buzz, and
   the naira total climbs.
4. **End spraying** sends every lamport of fee SOL back to the guest and deletes the phone key. Clearing the
   leftover allowance is one optional extra approval.

The guest's USDC stays in their wallet until a note is sent. The most the phone key could ever move is the
pouch amount: the token program enforces that cap, while the app is what sends notes only to the celebrant.
The key lives only in the phone's secure storage and is deleted at the end.

## How CoinGecko API is used

- Every note is priced in naira at the moment it's sprayed: the app reads CoinGecko's live **USDC → NGN**
  price (`/simple/price?ids=usd-coin&vs_currencies=ngn&include_last_updated_at=true`) and turns ₦1,000 into
  the exact USDC amount for that note, rounding down so a guest never sends more than they chose.
- The rate travels with the note: each note's on-chain memo records the naira value and the rate used
  (`owambe:1:n:<party>:<note no>:<naira>:<rate>:<name>`), so the celebrant's total in naira is what guests
  actually sprayed at the time, not today's rate applied afterwards.
- The pouch size, notes left and the celebrant's running total are all shown in naira from the same rate.
- The CoinGecko key never reaches the phone. A small Vercel function ([proxy/](proxy/)) holds it, calls
  CoinGecko, caches the answer for 30 seconds (a whole party stays far inside the Demo plan's 100 calls per
  minute), serves the last good rate for up to 10 minutes if CoinGecko is down, and tells the app how old
  the rate is. The app stops sending notes when the rate is more than five minutes old.
- "Price data by CoinGecko", linking to coingecko.com, sits beside every naira price in the app.

## How Solana Mobile is used

- Built from the official Solana Mobile template (`expo-kit-minimal`, created with
  `npx solana-mobile@latest create`): Expo, React Native and `@solana/kit`.
- Wallet connection and signing go through **Seeker Connect / Mobile Wallet Adapter**
  (`@solana-mobile/seeker-connect-react-native`): the celebrant approves *Start the party*, the guest
  approves the pouch, and both happen in the phone's own wallet app (Seed Vault on Seeker).
- One approval covers a whole night of spraying. The phone key that signs each note is stored in Android's
  Keystore-backed secure storage (`expo-secure-store`), never leaves the phone, and is deleted at the end.
- The flick uses the phone's accelerometer (`expo-sensors`) with haptic feedback on every note, and the
  party code is scanned with the camera (`expo-camera`): the app is meant for a phone in your hand on the
  dance floor.

## Run it

Requirements: Node 22, the Android SDK (for a development build), and a devnet wallet app on the device or
emulator (for example the Mobile Wallet Adapter Fake Wallet). MWA doesn't run in Expo Go.

```bash
# 1. The rate proxy (once): deploy proxy/ to Vercel with COINGECKO_API_KEY set. See proxy/README.md.

# 2. Core and proxy tests
npm install
npm test && npm run typecheck

# 3. The app
cd app
cp .env.example .env        # set EXPO_PUBLIC_RATE_URL to your proxy's /api/rate
npm install
npm test
npm run android             # development build on a connected device or emulator
```

No Android SDK? Every push to `main` builds an installable APK on GitHub Actions
([.github/workflows/ci.yml](.github/workflows/ci.yml)): open the run and download the `owambe-apk` artifact.
Set `EXPO_PUBLIC_RATE_URL` under the repository's Actions **variables** first so the APK knows the proxy.

Test money: devnet USDC from [Circle's faucet](https://faucet.circle.com) (mint
`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`) and a little devnet SOL for fees.

## Repository

| Path | What |
| --- | --- |
| [core/](core/) | Pricing, memos, transaction builders, the celebrant feed reader and flick detection, tested against the real SPL Token program in LiteSVM |
| [proxy/](proxy/) | The CoinGecko rate proxy (Vercel function) |
| [app/](app/) | The Android app |
| [scripts/](scripts/) | `devnet-allowance.ts`: the pouch end to end on devnet |
| [docs/](docs/) | [Plan](docs/PLAN.md), [architecture](docs/ARCHITECTURE.md), [decisions](docs/DECISIONS.md) |

Everything in this repository was written from 11 December 2026 for the hackathon.

## Screenshots

Coming with the first device build.

Data by [CoinGecko](https://www.coingecko.com/).
