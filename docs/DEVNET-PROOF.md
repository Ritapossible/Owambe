# Devnet proof, 12 December 2026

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
