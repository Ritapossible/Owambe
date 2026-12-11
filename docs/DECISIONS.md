# Decisions

Confirmed by Rita on 11 December 2026.

## 1. The pouch is a capped allowance, not a funded key

The guest signs **one** transaction through Mobile Wallet Adapter (Seed Vault on a Seeker):

1. `approveChecked` on the guest's USDC account: delegate = a keypair generated on the phone,
   amount = the pouch (for example ₦20,000 converted at the current rate).
2. `transfer` 0.002 SOL from the guest to the phone key, so it can pay flick fees.
3. A memo naming the party.

Why: the USDC never leaves the guest's wallet until a flick sends it; the SPL Token program
enforces the cap (the delegated amount drops with each transfer and stops at zero); a lost phone
loses nothing, because the key only exists on that phone and the guest can revoke from anywhere.

Options rejected:

| Option | Why not |
| --- | --- |
| A. Move the USDC to a phone key | If the key is lost (phone dies, app uninstalled) the unspent USDC is stuck. Kept as a fallback for a wallet that refuses approvals. |
| C. Escrow or session-key program | Three days or more of new on-chain code and review; not possible by 15 Dec. |

Known limits: one delegate per token account, so arming replaces any existing approval (the arming
screen says so). Revoke needs the owner's signature.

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
