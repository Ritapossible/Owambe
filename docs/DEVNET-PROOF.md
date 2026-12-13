# Devnet proof

## Script run, 12 December 2026

`npm run devnet:allowance` run end to end on Solana devnet with Circle's devnet USDC and the live naira
rate from the CoinGecko proxy. Every step is a real devnet transaction.

Rate: ₦1,368.21 per USDC (CoinGecko, via https://owambe-proxy.vercel.app/api/rate), so one ₦1,000 note is
0.730881 USDC and a ₦3,000 pouch is 2.192645 USDC.

| Step | What it shows | Transaction |
| --- | --- | --- |
| Party setup | The celebrant's USDC account exists and the party is named | [3Wb8L7…5teo](https://explorer.solana.com/tx/3Wb8L7ohghRFfhtJHHXGLzSxK83ozKw3NwFKhMMfRd9obeWTzSybs8eaDduPpjN7QYHCKJnZXrQeJEBsqbyc5teo?cluster=devnet) |
| Fill the pouch | **One** guest signature: a capped allowance to the phone key, plus fee SOL | [5pzd5Q…F2HR](https://explorer.solana.com/tx/5pzd5Qb1CqTRCXLgMqN3FdqWxRigTaHruZXL27YZjy42Z4My9gNa74cJF1Q4w958d9w4MfvZRmriwK4v5ma7F2HR?cluster=devnet) |
| Note 1 | Signed by the phone key alone; confirmed in 973 ms | [eWeCkH…o4g](https://explorer.solana.com/tx/eWeCkHN12yFLEFMBeDycNjmAL5UDN7NPzp31u5VfrExhhsxxPhgTWrHHpeuUxKcoKQizDzEyJcnuoVXuGDo5o4g?cluster=devnet) |
| Note 2 | Confirmed in 974 ms | [2FyVqn…K2W](https://explorer.solana.com/tx/2FyVqnJkYxR6nCcw9DRBWgJnPhiYmkLMR4RcxE3ruoSjpjqrr9m7sXhVenghd3cLhGZMYZdrtYpnnZAyNoKnK2W?cluster=devnet) |
| Note 3 | Confirmed in 974 ms | [3tt9FH…8HAA](https://explorer.solana.com/tx/3tt9FH6T8zsAMjBfHNg6f2N9nFptZzFypgJntuoRK9tvoqJSgpmcSgVcFQB9yvXsxNErQWpmec4QxEBnatT38HAA?cluster=devnet) |
| Note 4 | **Refused** by the token program: the pouch was spent | (no transaction: simulation failed at the cap) |
| Sweep | The phone key's leftover fee SOL goes back to the guest | [2uAngB…qneE2W](https://explorer.solana.com/tx/2uAngBc2Bg9Emy5du7ChyRTVkaXC9ypFxYAeLvrZJgiEEeU73tzSn6z5kCU7JtqSRTCL22siEb2f7jQeHzqneE2W?cluster=devnet) |
| Revoke | The guest clears the allowance | [5revCZ…HYHej](https://explorer.solana.com/tx/5revCZa2mmYmqovuYxWtEM68cpQwCwDv3pSo4P4tVqmUwSScGbJiRPYJzWzBxxQNJ3impjG2jCcFgS9oj2EHYHej?cluster=devnet) |

Result: the celebrant received 2.192643 USDC (each note rounds down, never over), and the guest's
allowance is 0. Guest `Cz2nuBfToJUNdvbBBXeu7KmeSFLSsuZDQiL4gJ5tcdUw`, celebrant
`3QjbRy1QVf49X8ut5nzbqm27myLaRGqL2uASsTdKgK9L`, phone key `86TPQX1u3jh1hEEsoXYY9nkLBSixm8rqksjDMBdj27ne`.
These are throwaway devnet wallets.

## On a phone, 13 December 2026

Rita's own test with the release APK: one Android phone, Phantom in Testnet Mode on Solana Devnet,
celebrant party "Rita Birthday" (party id `2kbb4pju`), guest pouch ₦10,000 in ₦1,000 notes at ₦1,376.25
per USDC from CoinGecko. Times are UTC.

| Step | What it shows | Time | Transaction |
| --- | --- | --- | --- |
| Fill the pouch | One approval in Phantom: ₦10,000 = 7.266121 USDC allowance to the pouch key, 0.002 SOL for fees, `owambe:1:arm:2kbb4pju` | 08:42:57 | [qQg8zc…TdH1](https://explorer.solana.com/tx/qQg8zc9h6nSpC1GzWiMdpKDbDG4XqY8wzkkbjASPMrS716eBJrFL6DLt582vMw6o2dv4k5ap9e7KZ6BmaXuTdH1?cluster=devnet) |
| Note 1 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:1:1000:1376.25` | 08:43:22 | [4BgeBm…YrqP](https://explorer.solana.com/tx/4BgeBmBhh4Apjae7eQbg7tP8oyaEdeEvz4Ty6km3k5TEYL3pSugHHkkDJmAea79WPH5mSwQVXhFXPcaNgU9aYrqP?cluster=devnet) |
| Note 2 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:2:1000:1376.25` | 08:43:24 | [42GSck…NbZF](https://explorer.solana.com/tx/42GSckun2PFwR9jeHE7k3NnBdZjmBoUrMGC8cYuhF1dAJknPB2xAgSaSi8usiy3Mn3wiGLqLri8G8WXzzcCSNbZF?cluster=devnet) |
| Note 3 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:3:1000:1376.25` | 08:43:24 | [2PsxmP…LbG6](https://explorer.solana.com/tx/2PsxmPC61BJn5XJqxvfYmpxHUv8pEAqbKirc6kQGyGwchKPYwZTx1UxQ7dpFAq8zs4MQ5tVah35XrYtedje5LbG6?cluster=devnet) |
| Note 4 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:4:1000:1376.25` | 08:43:25 | [t2LxzB…SVao](https://explorer.solana.com/tx/t2LxzB87SsTx5Lj8fur1Zv7k2f6dir8APFAECLvb3BzqwUtPJTm7moBTBnv877FbSiuNoKCSNi1VFX36gq5SVao?cluster=devnet) |
| Note 5 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:5:1000:1376.24` | 08:43:30 | [4aYSBY…jZz9](https://explorer.solana.com/tx/4aYSBY3FY7RZBxaSzkwMYWPpqewmmeBNQDBM1jvQi4D3i3wasLY68yGQ1qkZkDM2oPRbGH2HGnTzyHSdBH6FjZz9?cluster=devnet) |
| Note 6 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:6:1000:1376.24` | 08:43:31 | [2VuLYY…5wHp](https://explorer.solana.com/tx/2VuLYYcADQUHTAYkDhiScRFGEeC6t1im9zrjfeDTorZtocJ8wNTwbS3tLqaug6LesCZrEsh6oo9FZsWRLqnf5wHp?cluster=devnet) |
| Note 7 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:7:1000:1376.24` | 08:43:32 | [2wjRTV…wyst](https://explorer.solana.com/tx/2wjRTVyzzJ3KfFsMyHhqtHpk2ME5o2KTmKQvnaAjeec7REPUrSU3RwGwspufwx4gFqdkAcUFK6uzKeLJNKP8wyst?cluster=devnet) |
| Note 8 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:8:1000:1376.24` | 08:43:33 | [373brm…oRuT](https://explorer.solana.com/tx/373brmZpg5S2TFR67U6kqCgTmGLCUFz7bz2WNSX2Y4zSJVM7j9nQVBZM7LtoQZUcPHfX8tdejjBta7sYitUgoRuT?cluster=devnet) |
| Note 9 | ₦1,000 tapped, signed by the pouch key alone, `owambe:1:n:2kbb4pju:9:1000:1376.24` | 08:43:34 | [5W55pj…9xRv](https://explorer.solana.com/tx/5W55pjSdrMbjbrxsQ7faxRtAP8xbk6uctBqZdrCCBZpAhdHczfzK2qeqFaACEPvo8SjLWAhQM6Mazqn77UiH9xRv?cluster=devnet) |

Result, read back from devnet: the celebrant's USDC went from 20 to **26.539533** (nine notes, 6.539533
USDC, all confirmed, none failed); the guest's went from 20 to 13.460467. 0.726588 USDC of allowance was
left: the naira moved from ₦1,376.25 to ₦1,376.24 between notes 4 and 5, so a full ₦1,000 note needed
29 base units more than was left and the guard refused it. That USDC never left the guest's wallet. Since
then the last note takes what is left (`nextNote` in [core/src/pricing.ts](../core/src/pricing.ts), tested on
this exact pouch in [core/test/allowance.test.ts](../core/test/allowance.test.ts)), and **Top up pouch** adds
to the same pouch with one more approval.

Guest `72TtxxAAfkGumm18VmtjiR3CxtvPW4GJ8KDdEpxigL9B`, celebrant
`AcNK9Q7xSVBrRHaDLC7PjvhPqzkX5qHM9VHD5xSNMedu`, pouch key `FxbWCES7U59xpeA4qRDyYVd23yoj5WEMEDLy6hxNUEaD`
(devnet wallets).

## The pouch that holds its USDC, on a phone (13–14 December 2026)

Party "Birthday Cruise" (`7299QQAM`), celebrant `AcNK9Q7xSVBrRHaDLC7PjvhPqzkX5qHM9VHD5xSNMedu` on Phantom, guest on
Solana Mobile's Mock MWA Wallet (`4bizdr9z64Z6szgzB2byehcpDTk5CWe43RZ7gJnE2ocR`), both through Seeker Connect.

| Step | Transaction |
| --- | --- |
| Fill the pouch, ₦10,000 = 7.269819 USDC into the pouch key's own USDC account | [3EyWfi…FKA82](https://explorer.solana.com/tx/3EyWfitA6JWgPsDJXgmqsbqYqo5VJo25F4aGCknE9SioxNq7PLL4oTgXewFhBuKBY41sDp1CHzymZmmq4efFKA82?cluster=devnet) |
| Top up the same pouch, ₦5,000 | [4Ubmmk…eiRrT](https://explorer.solana.com/tx/4UbmmktanGQyaASHSYNn94dNyoBrF41ZkCJbkfoZPWsNBFNGhF1RZGzBiUHJVP8wiaBiP5XtVJQkQuuyJCeiWRrT?cluster=devnet) |
| Notes 1–12 from "Helen", signed by the pouch key with no wallet pop-up, 22:51:27–22:52:02 UTC | memos `owambe:1:n:7299QQAM:1…12:1000` |
| A second pouch, then notes 1–10 from "Faith", 23:09:11–23:09:20 UTC | [3TQtGk…VxySUw](https://explorer.solana.com/tx/3TQtGko9uyTjJgDCJzGchtdJoKkMQcVM2b7reiA5jZ7qyBDYcEcZzUVXkjLxAhQAkU27i4Sxw3xgtJthPPVxySUw?cluster=devnet) |

All 22 notes confirmed. The celebrant's USDC account went from 26.539533 to 42.533406 (+15.993873 USDC, 22 × ₦1,000).
Read back with the app's own note reader, the party totals 22 notes, ₦22,000.
