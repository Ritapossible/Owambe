/**
 * Proves the Owambe pouch on Solana devnet, end to end, with real devnet USDC:
 *   celebrant creates their USDC account → guest fills a ₦3,000 pouch (ONE guest signature: USDC into
 *   the pouch key's own account, plus fee SOL) → three ₦1,000 notes signed by the pouch key alone → a
 *   fourth note is refused (the pouch is empty) → the pouch key empties itself back to the guest.
 *
 * Usage (from the repo root):
 *   GUEST_KEYPAIR=~/.config/solana/id.json npm run devnet:allowance
 * Optional: RPC_URL (default https://api.devnet.solana.com), RATE_URL (your deployed /api/rate),
 *           NGN_PER_USDC (fixed rate if RATE_URL is not set, default 1500).
 * The guest needs ~0.05 devnet SOL (faucet.solana.com) and ≥ 3 devnet USDC (faucet.circle.com).
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import {
  appendTransactionMessageInstructions,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  devnet,
  generateKeyPairSigner,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type TransactionSigner,
} from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import { fetchToken } from '@solana-program/token';
import {
  DEFAULT_FEE_FUND_LAMPORTS,
  DEVNET_USDC_MINT,
  emptyPouchInstructions,
  encodeNoteMemo,
  fillPouchInstructions,
  findUsdcAccount,
  formatUsdc,
  nairaToUsdcBaseUnits,
  newPartyId,
  noteInstructions,
  partySetupInstructions,
} from '../core/src/index';

const RPC_URL = process.env.RPC_URL ?? 'https://api.devnet.solana.com';
const WS_URL = process.env.WS_URL ?? RPC_URL.replace(/^http/, 'ws');
const rpc = createSolanaRpc(devnet(RPC_URL));
const rpcSubscriptions = createSolanaRpcSubscriptions(devnet(WS_URL));
const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });
const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;

async function send(feePayer: TransactionSigner, ixs: Instruction[]): Promise<string> {
  const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const tx = await pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(ixs, m),
    (m) => signTransactionMessageWithSigners(m),
  );
  assertIsTransactionWithBlockhashLifetime(tx);
  await sendAndConfirm(tx, { commitment: 'confirmed' });
  return getSignatureFromTransaction(tx);
}

async function rate(): Promise<number> {
  if (process.env.RATE_URL) {
    const res = await fetch(process.env.RATE_URL);
    const body = (await res.json()) as { ngnPerUsdc: number };
    return body.ngnPerUsdc;
  }
  return Number(process.env.NGN_PER_USDC ?? 1500);
}

async function usdc(ata: Address) {
  const acct = await fetchToken(rpc, ata, { commitment: 'confirmed' });
  return { balance: acct.data.amount, delegate: acct.data.delegate };
}

async function main() {
  const path = (process.env.GUEST_KEYPAIR ?? '~/.config/solana/id.json').replace(/^~/, homedir());
  const guest = await createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(readFileSync(path, 'utf8')) as number[]));
  const celebrant = await generateKeyPairSigner();
  const phoneKey = await generateKeyPairSigner();
  const mint = DEVNET_USDC_MINT;
  const partyId = newPartyId();
  const ngnPerUsdc = await rate();
  const note = nairaToUsdcBaseUnits(1_000, ngnPerUsdc);
  const pouch = nairaToUsdcBaseUnits(3_000, ngnPerUsdc);
  const guestAta = await findUsdcAccount(guest.address, mint);
  const celebrantAta = await findUsdcAccount(celebrant.address, mint);
  const pouchAta = await findUsdcAccount(phoneKey.address, mint);
  const guestBefore = (await usdc(guestAta)).balance;

  console.log(`guest ${guest.address}\ncelebrant ${celebrant.address}\nphone key ${phoneKey.address}`);
  console.log(`rate ₦${ngnPerUsdc}/USDC → note ${formatUsdc(note, 6, 6)} USDC, pouch ${formatUsdc(pouch, 6, 6)} USDC`);

  // The celebrant needs a little SOL for their account's rent; the guest lends it for this test.
  console.log('fund celebrant', explorer(await send(guest, [getTransferSolInstruction({ source: guest, destination: celebrant.address, amount: 10_000_000n })])));
  console.log('party setup  ', explorer(await send(celebrant, partySetupInstructions({ celebrant, celebrantAta, mint, partyId }))));
  console.log(
    'fill (1 sig) ',
    explorer(await send(guest, fillPouchInstructions({ guest, guestAta, pouchAta, mint, phoneKey: phoneKey.address, amount: pouch, feeLamports: DEFAULT_FEE_FUND_LAMPORTS, partyId }))),
  );

  for (let n = 1; n <= 3; n++) {
    const memo = encodeNoteMemo({ partyId, noteNo: n, naira: 1_000, rate: ngnPerUsdc, name: 'Devnet test' });
    const t0 = Date.now();
    const sig = await send(phoneKey, noteInstructions({ phoneKey, pouchAta, celebrantAta, mint, amount: note, memo }));
    console.log(`note ${n}       `, explorer(sig), `${Date.now() - t0} ms to confirmed`);
  }

  let refused = false;
  try {
    await send(phoneKey, noteInstructions({ phoneKey, pouchAta, celebrantAta, mint, amount: note, memo: encodeNoteMemo({ partyId, noteNo: 4, naira: 1_000, rate: ngnPerUsdc }) }));
  } catch (e) {
    refused = true;
    console.log('note 4        refused: the pouch is empty ✔', (e as Error).message.split('\n')[0]);
  }
  if (!refused) throw new Error('Note 4 went through — the cap did not hold!');

  const { value: keyLamports } = await rpc.getBalance(phoneKey.address, { commitment: 'confirmed' }).send();
  const left = (await usdc(pouchAta)).balance;
  console.log(
    'empty        ',
    explorer(
      await send(
        phoneKey,
        emptyPouchInstructions({ phoneKey, pouchAta, pouchAtaExists: true, usdcLeft: left, guest: guest.address, guestAta, mint, phoneKeyLamports: keyLamports }),
      ),
    ),
  );

  const g = await usdc(guestAta);
  const c = await usdc(celebrantAta);
  console.log(`\ncelebrant received ${formatUsdc(c.balance, 6, 6)} USDC; guest spent ${formatUsdc(guestBefore - g.balance, 6, 6)} USDC`);
  if (c.balance !== note * 3n || guestBefore - g.balance !== note * 3n) throw new Error('Unexpected final balances');
  console.log('PASS: the pouch works on devnet.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
