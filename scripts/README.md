# Scripts

## `devnet-allowance.ts`

Runs the whole pouch on Solana devnet with Circle's devnet USDC and prints an explorer link for each step:
party setup, filling the pouch (one guest signature moves the USDC into the phone key's own account), three
₦1,000 notes signed by the phone key, a fourth note refused because the pouch is empty, then ending: the
leftover USDC and the fee SOL go back to the guest, signed by the phone key alone. (The name is from the
first design, an SPL allowance; see docs/DECISIONS.md.)

```bash
solana-keygen new -o ~/owambe-guest.json          # or use an existing devnet keypair
# fund it: ~0.05 SOL at https://faucet.solana.com, a few USDC at https://faucet.circle.com (Solana Devnet)
GUEST_KEYPAIR=~/owambe-guest.json npm run devnet:allowance
```

Optional env: `RPC_URL`, `WS_URL`, `RATE_URL` (your deployed `/api/rate`), `NGN_PER_USDC` (default 1500).
Keypair files are git-ignored; never commit one.
