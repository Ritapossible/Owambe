# Decisions

Confirmed by Rita on 11 December 2026.

## 1. The pouch is a funded key (changed 13 December 2026)

**Now.** The guest signs **one** transaction through Seeker Connect / Mobile Wallet Adapter:

1. Create the phone key's own USDC account (the pouch) and the celebrant's, if missing.
2. `transferChecked` the pouch amount from the guest's USDC account into the pouch.
3. `transfer` 0.002 SOL to the phone key for note fees, and a memo naming the party.

Each note is a `transferChecked` from the pouch, signed by the phone key. *End spraying* is signed by the
phone key alone: the unsprayed USDC goes back, the pouch account is closed (rent back to the guest), and the
fee SOL is swept. No wallet pop-up, and nothing to revoke. A top-up is one more transfer into the same pouch.

**Why it changed.** The first design (below) was an SPL allowance. On a real phone Phantom blocks
`approveChecked` as "allowing this dApp to withdraw funds from your account in the future", and only lets it
through after "Proceed anyway (unsafe)" and "Yes, confirm (unsafe)". Those extra screens took long enough
for the transaction's blockhash to expire, so filling a pouch failed, and the leftover revoke hit Phantom's
"Couldn't fetch network fee". A pouch that holds the USDC is a plain transfer every wallet shows calmly.

**Trade-off.** The USDC leaves the guest's wallet when the pouch is filled, not note by note. If the app is
uninstalled before *End spraying*, the key and whatever is still in the pouch are lost; the fill screen says
so. The phone key still can't touch the guest's wallet, and the most at risk is the pouch.

### The first design: a capped allowance (11 to 13 December)

The guest signed **one** transaction:

1. `approveChecked` on the guest's USDC account: delegate = a keypair generated on the phone,
   amount = the pouch (for example ₦20,000 converted at the current rate).
2. `transfer` 0.002 SOL from the guest to the phone key, so it can pay flick fees.
3. A memo naming the party.

Why: the USDC never leaves the guest's wallet until a flick sends it; the SPL Token program
enforces the cap (the delegated amount drops with each transfer and stops at zero); a lost phone
loses nothing, because the key only exists on that phone and the guest can revoke from anywhere.

What the chain does **not** enforce: where the notes go. An SPL allowance limits the amount, not the
destination, so the phone key could send the pouch to any USDC account. The app is what sends notes
only to the celebrant the guest scanned. The key is 32 raw bytes in the phone's SecureStore, so
anything that can read the app's secure storage could spend the rest of the pouch. The cap is the
guarantee; the recipient is the app's promise. An escrow program that pins the recipient is the
mainnet follow-up (option C below).

Options rejected:

| Option | Why not |
| --- | --- |
| A. Move the USDC to a phone key | If the key is lost (phone dies, app uninstalled) the unspent USDC is stuck. Kept as a fallback for a wallet that refuses approvals. (Chosen on 13 December: Phantom refuses approvals.) |
| C. Escrow or session-key program | Three days or more of new on-chain code and review; not possible by 15 Dec. |

Known limits: one delegate per token account, so arming replaces any existing approval (the arming
screen reads the account first and says so when there is one). Revoke needs the owner's signature.

## 2. Devnet for judging

Judges install the APK and use the Fake Wallet or Seed Vault on devnet. Devnet USDC from Circle's
faucet, devnet SOL from the Solana faucet. Mainnet USDC after the hackathon.

## 3. Rate proxy on Vercel, APK built locally or with EAS

`proxy/` is a single Vercel function holding the CoinGecko key. The APK is built either locally with
Gradle (needs the Android SDK) or with Expo's EAS build service (needs an Expo account, Rita's call).

## 4. USDC only, priced in naira

Notes are USDC, sized in naira at the CoinGecko USDC/NGN rate at the moment of the flick. The
celebrant summary also shows what the night's USDC is worth now versus when sprayed. Spraying other
tokens with a CoinGecko liquidity check is a stretch goal only.

## Pitch wording

The app never touches a naira note, so it is not the Section 21 CBN Act offence (spraying, dancing on
or stepping on naira). The CBN's own banknote guidance says to give cash gifts "in envelopes or via
electronic channels". Pitch it as the gesture, in USDC, never as a way around the law.

Sentence that sets it apart from Nawó, Doingz and Naira Rain: **guests spray from their own Solana
wallet, every note is priced in naira with CoinGecko, and the celebrant receives USDC directly, with no
card and no planner holding the money.**

## Look and feel

The app uses the landing page's design: party-night purple background (`#1A0826`), naira-note gold
for the one main action on each screen, cream for the second, Bricolage Grotesque for text and
JetBrains Mono for small labels. Tokens live in `app/constants/app-styles.ts` and the shared pieces
(Screen, Card, Button, Notice, Stat, EmptyState, LogoMark, icons) in `app/components/owambe-ui.tsx`.
Fonts are embedded at build time by the expo-font plugin (both SIL OFL 1.1, see
`app/assets/fonts/OFL.txt`); icons are drawn with react-native-svg, so there is no icon font. The
app icon, adaptive icon and splash are rendered from `proxy/public/logo.svg`. The main action sits in
a footer that stays on screen. Haptics: a light tap when the guest starts holding, a heavy one for
each note sent, a warning buzz when a flick is refused, a success buzz on the celebrant's phone for
each note received. The "Wallet check" developer screen keeps the template's light look.
