# Owambe

Spray your celebrant the way you always have, with a flick, in USDC.

At a Nigerian party (an *owambe*), guests "spray" the celebrant with naira notes on the dance floor. Owambe
keeps the gesture and moves the money on chain: a guest fills a **spray pouch** on their phone with one
wallet approval, and after that every flick of the phone sends one naira-priced note of USDC from the pouch
to the celebrant's wallet, with no more pop-ups. The celebrant's phone shows the total climbing as notes land.
*End spraying* sends whatever is left in the pouch straight back to the guest.

The guest pays from their own Solana wallet, each note is priced with CoinGecko at that moment, and the
celebrant receives USDC directly. There is no card, no app balance and no planner or server holding the money.

**Entry** for the Long Tail hackathon (CoinGecko API × Superteam Earn), **Seeker Mobile Apps track**. Runs
on Solana **devnet** with test USDC. Native Android (Expo / React Native), wallets through **Solana Mobile
Seeker Connect**, prices from the **CoinGecko API** through our own proxy.

**Demo video:** [watch it on the Owambe site](https://owambe-proxy.vercel.app/#demo) (1:44, or [download the MP4](https://owambe-proxy.vercel.app/owambe-demo.mp4)) · **APK:**
https://github.com/Ritapossible/Owambe/releases/latest/download/owambe.apk

## Why: spraying cash can now land you in court

Spraying is how Nigerians celebrate, but in Nigeria, spraying paper naira is an offence. Section 21(3) of the
Central Bank of Nigeria Act 2007 makes the "spraying of, dancing or matching on the Naira" at social occasions
an abuse of the currency, punishable by at least six months in prison, a fine of at least ₦50,000, or both
([CBN](https://www.cbn.gov.ng/Out/2023/OFISD/CBN%20Press%20Release%20-%20February%202%202023.pdf),
[Dubawa](https://dubawa.org/spraying-of-naira-notes-is-an-offence-punishable-by-imprisonment-in-nigeria/)).
The CBN says it works with the EFCC and the police to enforce it
([TheCable](https://www.thecable.ng/?p=596728)), and the EFCC prosecutes it:

- **April 2024:** a Lagos court jailed Bobrisky for six months, with no option of a fine, for spraying naira at
  events ([EFCC](https://www.efcc.gov.ng/news-and-information/news-release/9970-lagos-court-jails-bobrisky-six-months-for-naira-abuse)).
- **2025:** courts in Kano convicted a groom for spraying naira at his wedding
  ([allAfrica](https://allafrica.com/stories/202504080384.html)) and a TikToker for spraying naira at a party
  ([allAfrica](https://allafrica.com/stories/202505150420.html)).
- **2026:** EFCC cases in Delta and Edo ended with 10 people convicted in July
  ([Premium Times](https://www.premiumtimesng.com/regional/south-south-regional/893506-efcc-secures-conviction-of-10-for-naira-abuse.html)),
  12 jailed over a party in Warri ([P.M. News](https://pmnewsnigeria.com/2026/07/21/12-jailed-for-spraying-naira-at-warri-party/))
  and five more in Asaba in October ([Sahara Reporters](https://saharareporters.com/2026/10/16/five-men-jailed-spraying-naira-notes-social-events-delta)).

Owambe keeps the gesture and drops the paper. Each "note" is a USDC transfer priced in naira, sent from the
guest's pouch straight to the celebrant's wallet, so no naira notes are sprayed, danced on or left on the floor.
(This is a devnet demo with test USDC, and not legal advice.)

## Screenshots

From a real phone on Solana devnet, 13–14 December 2026:

| Connect: Seeker Connect asks which wallet | Wallet connected | Fill the pouch (CoinGecko rate) |
| --- | --- | --- |
| ![Seeker Connect wallet choice](docs/screenshots/0-seeker-connect.png) | ![Wallet connected](docs/screenshots/0-wallet-connected.png) | ![Fill the pouch](docs/screenshots/1-fill-pouch.png) |

| One approval, through Seeker Connect | Spraying, no pop-ups | Top up the same pouch |
| --- | --- | --- |
| ![Seeker Connect approval](docs/screenshots/2-seeker-connect-approve.png) | ![Spraying](docs/screenshots/3-spraying.png) | ![Top up](docs/screenshots/4-top-up.png) |

## For judges: check it in 5 minutes

1. **Install** https://github.com/Ritapossible/Owambe/releases/latest/download/owambe.apk on an Android
   phone (debug-signed, so Android may ask before installing).
2. **Wallet on devnet:** Phantom with Testnet Mode on and **Solana Devnet** picked (or Solflare on
   devnet). Fund it with a little devnet SOL (https://faucet.solana.com) and a few devnet USDC
   (https://faucet.circle.com, Solana Devnet). Phantom is slow on devnet (it can't estimate fees there);
   for the quickest run use Solana Mobile's **Mock MWA Wallet** for the guest:
   https://github.com/Ritapossible/Owambe/releases/download/test-wallet/mock-mwa-wallet.apk (open it, tap
   **Authenticate**, connect from Owambe, then fund the address Owambe shows).
3. **Celebrant** (phone A): open Owambe, connect a wallet, **Start the party** (no approval needed: the first
   guest's pouch opens the celebrant's USDC account). A party QR appears.
4. **Guest** (phone B, or a second wallet): scan the code, fill a ₦3,000 pouch with ₦1,000 notes, approve
   once. Hold the spray button and flick (or turn on tap mode). Each note lands on phone A within seconds,
   falls down the screen, and the naira total climbs; **view** opens the transfer in Solana Explorer.
5. **Watch the guards:** the fourth ₦1,000 note is refused (the pouch is empty, and the token program won't
   send more than it holds); **End spraying** returns the unsprayed USDC and the fee SOL and deletes the phone
   key, with no wallet pop-up.
6. **Then and now** on phone A shows the notes' naira when sprayed against today's CoinGecko rate, with
   the naira's last 24 hours as a chart and the total in dollars.

Already run on devnet, with every transaction linked: [docs/DEVNET-PROOF.md](docs/DEVNET-PROOF.md). By
script: one guest approval, three notes confirmed in under a second each, the fourth refused at the cap, SOL
swept back, allowance revoked (that run used the first pouch design, below). **On a phone** (13 December 2026, party "Rita Birthday"): one Phantom approval,
then nine ₦1,000 notes tapped in 12 seconds, all confirmed; the celebrant's USDC went from 20 to 26.54
(guest `72TtxxAAfkGumm18VmtjiR3CxtvPW4GJ8KDdEpxigL9B`). **With the pouch that holds its USDC** (13–14
December, party "Birthday Cruise"): fill, 12 notes, a top-up, then a second guest's 10 notes; all 22
confirmed and the celebrant's USDC went from 26.54 to 42.53.

The first pouch was an SPL allowance (`approveChecked`) to the phone key. On a phone, Phantom blocks that
approval as "allowing this dApp to withdraw funds from your account in the future", behind two "unsafe"
taps that let the transaction expire. So the pouch now holds the USDC itself; see
[docs/DECISIONS.md](docs/DECISIONS.md).

No phone to hand? `npm install && npm test` runs the whole pouch (fill, notes, the empty pouch refusing, top-up, end)
against the real SPL Token program in LiteSVM, and
`curl https://owambe-proxy.vercel.app/api/rate` shows the live CoinGecko rate the app uses, with its age
(and `/api/history` the 24-hour chart).

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant C as Celebrant's phone
    participant G as Guest's phone (Owambe)
    participant W as Guest's wallet<br/>(Seeker Connect / MWA)
    participant P as Rate proxy<br/>(CoinGecko key stays here)
    participant S as Solana devnet

    C->>C: Start the party (no approval)
    C-->>G: Party QR code or shared code
    G->>P: Naira rate for USDC
    P-->>G: Live CoinGecko rate (refused if older than 5 min)
    G->>W: Fill pouch: one transaction to approve
    W->>S: Signed: USDC into the pouch (owned by a key on the guest's phone),<br/>0.002 SOL for note fees, celebrant's USDC account if needed
    loop Every flick (or tap)
        G->>S: One note of USDC to the celebrant, signed by the phone key, no pop-up
        S-->>C: Note lands: it falls down the screen, the naira total climbs
    end
    G->>W: Top up pouch (one more approval, only when it runs low)
    G->>S: End spraying: unsprayed USDC and fee SOL back to the guest, phone key deleted
```

The phone key can only ever move what is in the pouch. The guest's wallet signs only to fill or top up the
pouch; every note goes out with no pop-up.

1. **Celebrant** opens Owambe, connects their wallet and taps *Start the party* (no approval: the first
   guest's pouch opens the celebrant's USDC account). Owambe shows a party QR code and a **Share** button
   for a code a guest can paste. A party lost to a reinstall can be reopened from its memos on chain.
2. **Guest** scans the code (or pastes it), picks a pouch (say ₦10,000) and a note size (say ₦1,000), and
   approves **one** transaction. It does three things:
   - moves the pouch amount of USDC into a USDC account owned by a key created on the guest's phone (the
     pouch), so the phone key can send **the pouch and no more**,
   - gives that phone key 0.002 SOL for note fees,
   - creates the celebrant's USDC account if it doesn't exist yet.
3. The guest **holds the spray button and flicks** the phone (or switches on tap mode). Each flick sends one
   note to the celebrant, signed by the phone key, with no wallet pop-up. The phone refuses to send a note
   past the pouch, while the button isn't held, faster than one every 350 ms, or with a naira rate older than
   five minutes. On the celebrant's phone each note flutters down the screen as it lands, with a buzz, and
   the naira total climbs.
4. When the pouch runs low, **Top up pouch** adds more with one approval, to the same phone key (the last
   note takes whatever is left, so a small rate move never strands it). **End spraying** needs no wallet:
   the phone key sends the unsprayed USDC back to the guest, closes the pouch account (its rent goes back
   too), returns every lamport of fee SOL, and is deleted.

The most the phone key can ever move is what is in the pouch: it can't touch the guest's wallet. The chain
does not pin where notes go; the app is what sends notes only to the celebrant you scanned. The key lives
only in the phone's secure storage, so **end spraying before uninstalling Owambe**: uninstalling deletes the
key, and with it whatever is still in the pouch. Filling refuses a naira rate older than five minutes.

## How CoinGecko API is used

Two CoinGecko endpoints, five uses:

| Endpoint | What Owambe does with it |
| --- | --- |
| `/simple/price?ids=usd-coin&vs_currencies=ngn,usd,gbp,eur,cad,ghs,kes,zar&include_24hr_change=true&include_last_updated_at=true` | Prices every note in naira; checks USDC is on its $1 peg before any money moves; shows a guest from abroad the pouch in their own currency; shows the naira's 24-hour move |
| `/coins/usd-coin/market_chart?vs_currency=ngn&days=1` | Draws the naira's last 24 hours on the celebrant's "Then and now" card |

- Every note is priced in naira at the moment it's sprayed: the app reads CoinGecko's live **USDC → NGN**
  price and turns ₦1,000 into the exact USDC amount for that note, rounding down so a guest never sends
  more than they chose.
- **Peg check:** the same call returns USDC's price in US dollars. If it is more than 1% away from $1, the
  app won't fill a pouch and won't send a note ("USDC isn't trading at $1 on CoinGecko right now"), because
  a note priced in naira through USDC is only fair while USDC is worth a dollar. This is a guard in
  [core/src/guards.ts](core/src/guards.ts), next to the cap, fee and stale-rate rules, with tests.
- **Your own currency:** half the guests at a Nigerian party may live in London, Toronto, Accra or Nairobi.
  A guest can pick GBP, USD, EUR, CAD, GHS, KES or ZAR, and the pouch, each note and what they've sprayed
  are shown in that currency too ("That's about £5.71 in British pounds, £0.57 a note"). Notes are still
  priced and recorded in naira; the extra currency is for the guest's own sense of what they're giving.
- The rate travels with the note: each note's on-chain memo records the naira value and the rate used
  (`owambe:1:n:<party>:<note no>:<naira>:<rate>:<name>`), so the celebrant's total in naira is what guests
  actually sprayed at the time, not today's rate applied afterwards. A guest writes their own memo, so the
  celebrant's phone checks it: a memo rate more than 5% away from the celebrant's own live CoinGecko rate is
  ignored and the note is priced at the celebrant's rate, so nobody can pad the total or the leaderboard.
- The pouch size, notes left and the celebrant's running total are all shown in naira from the same rate.
- **Then and now:** the celebrant's screen compares the naira the notes were worth when they landed (each
  at its own checked rate) with what the same USDC is worth at today's CoinGecko rate, and shows the range
  of rates the night's notes were priced at. USDC keeps its dollar value while the naira moves, so this is
  the gift's naira value protected, in one card. Under it, a small chart of the naira's last 24 hours
  (CoinGecko market chart, cached 5 minutes) with the low, the high, and whether the naira got weaker or
  stronger; the running total also shows the USDC in dollars at CoinGecko's price.
- The CoinGecko key never reaches the phone. A small Vercel function ([proxy/](proxy/)) holds it, calls
  CoinGecko, caches the answer for 30 seconds (a whole party stays far inside the Demo plan's 100 calls per
  minute), serves the last good rate for up to 10 minutes if CoinGecko is down, and tells the app how old
  the rate is. The app stops sending notes when the rate is more than five minutes old. A price outside
  ₦500 to ₦5,000 per USDC is treated as a bad answer, by both the proxy and the app, and each caller is
  limited to 60 requests a minute. All eight currencies come from one call, so the extras cost no more
  CoinGecko calls than naira alone.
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
([.github/workflows/ci.yml](.github/workflows/ci.yml)) and publishes it as the
[latest release](https://github.com/Ritapossible/Owambe/releases/latest), so this link always gets the newest
build without signing in: https://github.com/Ritapossible/Owambe/releases/latest/download/owambe.apk
The APK gets its naira rate from the deployed proxy (https://owambe-proxy.vercel.app/api/rate); set the
`EXPO_PUBLIC_RATE_URL` Actions **variable** to point it at another one.
The APK is built for 64-bit ARM phones only (`arm64-v8a`: the Seeker and nearly every Android phone
since 2019), which keeps the download small; remove `./plugins/with-arm64-only.js` from `app/app.json` to
build for every CPU type again.

Using Phantom (or Solflare, Backpack) instead of the Seeker wallet:

- Turn on Phantom's Testnet Mode and pick **Solana Devnet**, and unlock Phantom before tapping a button in
  Owambe, so the wallet answers quickly.
- Owambe asks the wallet only to sign when it can, then sends the transaction itself through devnet (with
  backups), so the wallet's own network setting doesn't decide where it lands.
- Wallets show Owambe with its site, https://owambe-proxy.vercel.app. That site serves
  `/.well-known/assetlinks.json`, which links it to the app package `com.ritapossible.owambe` signed with the
  CI build's debug key. Whether a wallet shows Owambe as verified is the wallet's choice; release signing
  and a listing in the Solana dApp Store are the sure way.
- Phantom must be in **Testnet Mode with Solana Devnet** picked: in Testnet Mode it turns down any other
  network, and Owambe only ever asks for devnet.
- Phantom doesn't always honour the token it handed out at connect. Seeker Connect then reports
  "declined" though nobody tapped anything, so Owambe sends that request once more, which authorizes
  afresh and goes through. A request the wallet lost while being unlocked is also sent once more. Owambe
  asks the wallet only to sign, and sends every transaction to devnet itself. Each wallet transaction
  carries its own compute limit and price, so the wallet has no fee to estimate (Phantom's devnet fee
  estimate often fails with "Couldn't fetch network fee"). See
  [app/utils/wallet-connect.ts](app/utils/wallet-connect.ts).
- Phantom on devnet shows "Couldn't fetch network fee" and calls devnet USDC "Unknown". Devnet itself prices
  a pouch fill at 0.000006 SOL; the warning is Phantom's own fee service. A devnet blockhash lives about a
  minute, so Owambe fetches it at `confirmed` just before the wallet opens, and if it runs out while the
  sheet is open, builds the transaction again and asks the wallet once more by itself.
- **No Phantom, or Phantom too slow?** Install Solana Mobile's Mock MWA Wallet, built unchanged from its
  source by [a workflow here](.github/workflows/test-wallet.yml):
  https://github.com/Ritapossible/Owambe/releases/download/test-wallet/mock-mwa-wallet.apk. It approves in a
  sheet over Owambe on devnet, with no app switch. Tap **Authenticate** in it first, fund its address with
  devnet SOL and USDC, then pick it in Owambe's **Connect with Seeker** chooser. Testing only.
- The connect button is drawn by Owambe (the SDK's Compose button crashes the new React Native renderer);
  everything behind it is the Seeker Connect SDK, including its own Seeker Connect cards while the wallet
  works.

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

## License

[MIT](LICENSE) © 2026 Rita

Data by [CoinGecko](https://www.coingecko.com/).
