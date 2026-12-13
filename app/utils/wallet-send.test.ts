import { describe, expect, it, vi } from 'vitest'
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
import { readSignedTransaction, retryOnExpiredBlockhash, signingMode } from './wallet-send'
import { formatError, isWalletError, NO_SOL_MESSAGE, refusedBeforeSending, WALLET_MESSAGES } from './format-error'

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

  it('names the reason when Solana refuses a transaction, from kit codes alone (release builds)', () => {
    const kit = (code: number, cause?: unknown) =>
      Object.assign(
        new Error(
          `Solana error #${code}; Decode this error by running \`npx @solana/errors decode -- ${code} 'X19j'\``,
        ),
        {
          context: { __code: code },
          cause,
        },
      )
    expect(refusedBeforeSending(kit(-32002, kit(7050003)))).toBe(true)
    expect(refusedBeforeSending(new Error('The transaction did not confirm in time'))).toBe(false)
    expect(formatError(kit(-32002, kit(7050003)))).toBe(NO_SOL_MESSAGE)
    expect(formatError(kit(-32002, kit(7050005)))).toBe(NO_SOL_MESSAGE)
    expect(formatError(kit(-32002, kit(7050008)))).toMatch(/took too long in your wallet/)
    expect(formatError(kit(-32002, kit(7050012)))).toBe(
      'Solana turned this down before it ran (code 7050012). Nothing was sent. Tap Try again.',
    )
    // Exactly what the phone showed: the message alone, no context object.
    expect(
      formatError(
        new Error("Solana error #-32002; Decode this error by running `npx @solana/errors decode -- -32002 'X19j'`"),
      ),
    ).toBe('Solana turned this down before it ran. Nothing was sent. Tap Try again.')
  })

  it('leaves ordinary errors alone', () => {
    expect(isWalletError(new Error('nope'))).toBe(false)
    expect(formatError(new Error('nope'))).toBe('nope')
  })
})

describe('retryOnExpiredBlockhash', () => {
  const expired = () =>
    Object.assign(new Error('Solana error #-32002'), {
      context: { __code: -32002 },
      cause: Object.assign(new Error('Solana error #7050008'), { context: { __code: 7050008 } }),
    })

  it('builds and asks once more when the blockhash ran out in the wallet', async () => {
    const attempt = vi.fn().mockRejectedValueOnce(expired()).mockResolvedValueOnce('sig')
    await expect(retryOnExpiredBlockhash(attempt)).resolves.toBe('sig')
    expect(attempt).toHaveBeenCalledTimes(2)
  })

  it('gives up after the second expiry, and never retries other errors', async () => {
    const twice = vi.fn().mockRejectedValue(expired())
    await expect(retryOnExpiredBlockhash(twice)).rejects.toThrow()
    expect(twice).toHaveBeenCalledTimes(2)
    const declined = vi.fn().mockRejectedValue(new Error('declined'))
    await expect(retryOnExpiredBlockhash(declined)).rejects.toThrow('declined')
    expect(declined).toHaveBeenCalledOnce()
  })
})
