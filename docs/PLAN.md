# Build plan, 11 to 15 December 2026

Submit by **Tuesday 15 December, 17:00 UTC (18:00 Lagos)**; hard deadline 23:59 UTC.

## Friday 11 December: prove the hard parts

- [x] Allowance proof: approve a delegate, send notes as the delegate, a note over the cap is refused, sweep SOL, revoke (`core/` tests in LiteSVM pass; `scripts/devnet-allowance.ts` passed on devnet 12 Dec, see [DEVNET-PROOF.md](DEVNET-PROOF.md))
- [x] 13 Dec: pouch redesigned as a funded phone-key USDC account (Phantom blocks approvals); end needs no wallet
- [ ] Scaffold the app from the template (done 11 Dec); development build; connect and sign with the Fake Wallet on an emulator (needs the Android SDK)
- [ ] Rate proxy deployed to Vercel with the CoinGecko key in its environment; `/api/rate` answers
- [x] Celebrant mode: name the party, create the USDC account, show the party code (built and tested; not yet run on a phone)

## Saturday 12 December: one flick works

- [x] Guest mode: scan or paste the code, arm the pouch with one signature, save the phone key (built and tested; not yet run on a phone)
- [x] Flick detection with hold-to-spray, tap mode, haptics, the note transfer with its memo (built and tested; flick threshold to tune on a real phone)
- [ ] CoinGecko access form for free Analyst API, due 12 December 23:59 UTC (Rita)

## Sunday 13 December: the other phone and the safety net

- [x] Celebrant live total by polling the chain every 3 s, rebuilt on relaunch (no websocket; public devnet sockets drop)
- [x] End party: send back unsprayed USDC and SOL, close the pouch, delete the key
- [x] Crash recovery: kill the app mid-party and resume from the chain (guest and celebrant relaunch tests; not yet tried on a phone)
- [ ] Full two-phone run on devnet

## Monday 14 December: make it look and read right

- [x] Falling-note animation on the celebrant screen (skips old notes on relaunch, caps the shower at 14, off with reduced motion; not yet seen on a phone)
- [ ] Empty and error states, CoinGecko credit beside every rate
- [x] Release APK from CI, installed on a phone with Phantom and the Mock MWA Wallet (13 Dec)
- [x] README: "How CoinGecko API is used", "How Solana Mobile is used", setup, `.env.example`, 3 screenshots, five-minute check for judges, what was built from 11 Dec
- [ ] Record the video

## Tuesday 15 December: submit

- [ ] Fresh-install test once more
- [ ] GitHub release with the APK; video link in the README
- [ ] Submit on Superteam Earn

## Video (under 3 minutes)

1. 0:00–0:25 The problem: spraying is loved, collectors pocket notes, the CBN asks for electronic gifts.
2. 0:25–1:00 Guest arms a ₦20,000 pouch with one Seed Vault signature and scans the code.
3. 1:00–1:45 One flick, notes fall, the total climbs on the second phone. Then three fast flicks.
4. 1:45–2:20 The rate and its CoinGecko credit, the cap stopping a flick, End party returning the SOL.
5. 2:20–2:55 How it works, and the sentence that sets it apart.

## Cut order if time runs short

1. Falling-note animation (keep the buzz and a counter)
2. Celebrant "worth then and now" summary (built 12 Dec)
3. Revoke inside the app (keep sweep and key deletion)
4. Websocket (polling alone)
5. Note sizes other than ₦1,000

Never cut: MWA connect and sign, the CoinGecko-priced note, the celebrant total, the release APK.

## Track rules (Seeker listing, checked 11 Dec)

- Native Android from the official template; no PWA or wrapped web app.
- MWA or Seeker Connect connect and sign must work when judges install the APK; devnet allowed.
- CoinGecko through our own backend; key never in the APK or the repo; attribution where shown.
- Public repo, APK in a GitHub release, video ≤ 3 min, README sections above, 2–4 screenshots.
- One project, one track. Judging: usefulness, CoinGecko data at work, execution, Solana integration,
  design and demo. Winners 22 December.

## Risks and tests

| Risk | Response |
| --- | --- |
| A wallet warns about or refuses the approval | Test Fake Wallet, Seed Vault and one common wallet on day 1; fall back to a funded phone key for that wallet |
| Identical notes dropped as duplicates | Unique memo per note |
| CoinGecko limit or outage | 30 s cache; last good rate with its age; no arming on a rate older than 5 min |
| Dancing sets off flicks | Hold-to-spray, firm threshold, cooldown |
| Public devnet RPC flaky | Retries; polling fallback |
| APK fails on a judge's phone | Fresh-install tests Monday and Tuesday |
| Read as a template reskin | README lists what was built: pouch, flick, party code, live total |
| Key leak | Key only in Vercel and an uncommitted `.env`; scan history before release |

Tests: unit (pricing, rounding, cap, memo, builders), flick detector on recorded traces, LiteSVM
allowance flow, devnet script, two-phone manual matrix (kill app, airplane mode, reinstall, celebrant relaunch).
