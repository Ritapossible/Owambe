import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  generateKeyPairSigner,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type TransactionSigner,
} from '@solana/kit';
import { getCreateAccountInstruction } from '@solana-program/system';
import {
  TOKEN_PROGRAM_ADDRESS,
  getInitializeMint2Instruction,
  getMintSize,
  getMintToCheckedInstruction,
  getCreateAssociatedTokenIdempotentInstruction,
} from '@solana-program/token';
import { FailedTransactionMetadata, LiteSVM, TransactionMetadata } from 'litesvm';
import { findUsdcAccount } from '../src';

export type Sent = { ok: true; meta: TransactionMetadata } | { ok: false; err: string; logs: string[] };

export async function send(svm: LiteSVM, feePayer: TransactionSigner, ixs: Instruction[]): Promise<Sent> {
  const tx = await pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => svm.setTransactionMessageLifetimeUsingLatestBlockhash(m),
    (m) => appendTransactionMessageInstructions(ixs, m),
    (m) => signTransactionMessageWithSigners(m),
  );
  const res = svm.sendTransaction(tx);
  svm.expireBlockhash();
  if (res instanceof FailedTransactionMetadata) {
    const e = res.err() as unknown; return { ok: false, err: typeof e === "object" ? JSON.stringify(e, (_k, v) => (typeof v === "bigint" ? v.toString() : v)) + " " + String((e as {constructor?: {name?: string}})?.constructor?.name) : String(e), logs: res.meta().logs() };
  }
  return { ok: true, meta: res };
}

export async function mustSend(svm: LiteSVM, feePayer: TransactionSigner, ixs: Instruction[]) {
  const r = await send(svm, feePayer, ixs);
  if (!r.ok) throw new Error(`tx failed: ${r.err}\n${r.logs.join('\n')}`);
  return r.meta;
}

/** A fresh SVM with a 6-decimal "USDC" mint and a funded guest. */
export async function setup() {
  const svm = new LiteSVM();
  const authority = await generateKeyPairSigner();
  const mintKp = await generateKeyPairSigner();
  const guest = await generateKeyPairSigner();
  const celebrant = await generateKeyPairSigner();
  for (const s of [authority, guest, celebrant]) svm.airdrop(s.address, lamports(10_000_000_000n));

  const space = BigInt(getMintSize());
  await mustSend(svm, authority, [
    getCreateAccountInstruction({
      payer: authority,
      newAccount: mintKp,
      lamports: lamports(svm.minimumBalanceForRentExemption(space)),
      space,
      programAddress: TOKEN_PROGRAM_ADDRESS,
    }),
    getInitializeMint2Instruction({ mint: mintKp.address, decimals: 6, mintAuthority: authority.address }),
  ]);
  const mint = mintKp.address;
  const guestAta = await findUsdcAccount(guest.address, mint);
  await mustSend(svm, authority, [
    getCreateAssociatedTokenIdempotentInstruction({ payer: authority, ata: guestAta, owner: guest.address, mint }),
    getMintToCheckedInstruction({ mint, token: guestAta, mintAuthority: authority, amount: 100_000_000n, decimals: 6 }), // 100 USDC
  ]);
  return { svm, mint, guest, celebrant, guestAta };
}

export function tokenData(svm: LiteSVM, account: Address): Uint8Array {
  const acct = svm.getAccount(account);
  if (!acct.exists) throw new Error(`missing account ${account}`);
  return acct.data as Uint8Array;
}
