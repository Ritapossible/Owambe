import { describe, expect, it } from 'vitest'
import {
  Address,
  appendTransactionMessageInstructions,
  Blockhash,
  compileTransaction,
  createTransactionMessage,
  generateKeyPairSigner,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from '@solana/kit'
import { readSignedTransaction, signingMode } from './wallet-send'
import { formatError, isWalletError, NO_SOL_MESSAGE, WALLET_MESSAGES } from './format-error'

const base = { supportedTransactionVersions: [0], features: [] as string[], supportsSignAndSendTransactions: true }

describe('signingMode', () => {
  it('lets the wallet only sign when it can, so Owambe sends it', () => {
    expect(signingMode({ ...base, features: ['solana:signTransactions'] })).toBe('sign')
  })

  it('asks the wallet to sign and send only when it says it can’t sign alone', () => {
    expect(signingMode({ ...base, features: ['solana:signInWithSolana'] })).toBe('sign-and-send')
  })

  it('signs only when the wallet lists no features (older wallets such as Phantom)', () => {
    expect(signingMode(base)).toBe('sign')
  })

  it('falls back to signing when the wallet can’t send', () => {
    expect(signingMode({ ...base, supportsSignAndSendTransactions: false })).toBe('sign')
  })

  it('signs only when nothing is known about the wallet', () => {
    expect(signingMode(undefined)).toBe('sign')
  })
})

describe('readSignedTransaction', () => {
  it('returns the fee payer’s signature and the transaction to send', async () => {
    const payer = await generateKeyPairSigner()
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(payer, m),
      (m) =>
        setTransactionMessageLifetimeUsingBlockhash(
          { blockhash: '11111111111111111111111111111111' as Blockhash, lastValidBlockHeight: 1n },
          m,
        ),
      (m) => appendTransactionMessageInstructions([], m),
    )
    const signed = await signTransactionMessageWithSigners(message)
    const bytes = new Uint8Array(getTransactionEncoder().encode(signed))
    const { signature, wire } = readSignedTransaction(bytes)
    expect(signature).toMatch(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/)
    expect(Buffer.from(wire, 'base64')).toEqual(Buffer.from(bytes))
  })

  it('refuses a transaction the wallet didn’t sign', () => {
    const unsigned = compileTransaction(
      pipe(
        createTransactionMessage({ version: 0 }),
        (m) => ({ ...m, feePayer: { address: '11111111111111111111111111111112' as Address } }),
        (m) =>
          setTransactionMessageLifetimeUsingBlockhash(
            { blockhash: '11111111111111111111111111111111' as Blockhash, lastValidBlockHeight: 1n },
            m,
          ),
      ),
    )
    const bytes = new Uint8Array(getTransactionEncoder().encode(unsigned))
    expect(() => readSignedTransaction(bytes)).toThrow()
  })
})

class FakeSeekerError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'SeekerConnectError'
  }
}

describe('wallet errors', () => {
  it('explains an ended wallet session and says what to do', () => {
    const error = new FakeSeekerError('session-closed', 'The wallet session ended')
    expect(isWalletError(error)).toBe(true)
    expect(formatError(error)).toBe(WALLET_MESSAGES['session-closed'])
    expect(formatError(error)).toMatch(/Try again/)
  })

  it('has plain words for a declined request and a wallet that never opened', () => {
    expect(formatError(new FakeSeekerError('request-declined', 'x'))).toMatch(/Nothing was sent/)
    expect(formatError(new FakeSeekerError('association-failed', 'x'))).toMatch(/unlock it, come back to Owambe/)
  })

  it('keeps the wallet’s own words for other wallet problems', () => {
    expect(formatError(new FakeSeekerError('wallet-error', 'The wallet reported error -1: busy'))).toBe(
      'Your wallet reported a problem: The wallet reported error -1: busy',
    )
  })

  it('says when the wallet has no SOL for the fee', () => {
    expect(
      formatError(
        new Error('Transaction simulation failed: Attempt to debit an account but found no record of a prior credit.'),
      ),
    ).toBe(NO_SOL_MESSAGE)
  })

  it('leaves ordinary errors alone', () => {
    expect(isWalletError(new Error('nope'))).toBe(false)
    expect(formatError(new Error('nope'))).toBe('nope')
  })
})
