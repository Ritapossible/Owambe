import { describe, expect, it, vi } from 'vitest'
import type { StoredAuthorization } from '@solana-mobile/seeker-connect-react-native'
import { connectWithFallback, FALLBACK_WALLET_CHAIN, mustSignOnly, usableChain } from './wallet-connect'

const DEVNET = 'solana:devnet'
const base = { associationTimeoutMs: 60_000, identity: { name: 'Owambe', uri: 'https://owambe.test' } }
const fail = (code: string) => Object.assign(new Error(code), { name: 'SeekerConnectError', code })
const auth = (chain: string) =>
  ({ chain, accounts: [{ address: 'A' }], authToken: 't' }) as unknown as StoredAuthorization

/** A fake SDK: each connect() answers with the next outcome; records the chain it was configured for. */
function sdk(...outcomes: (string | 'ok')[]) {
  let chain = ''
  const asked: string[] = []
  return {
    asked,
    configure: vi.fn(async (c: { chain?: string }) => void (chain = c.chain!)),
    connect: vi.fn(async () => {
      asked.push(chain)
      const next = outcomes.shift()
      if (next === undefined || next === 'ok') return auth(chain)
      throw fail(next)
    }),
  }
}

describe('connecting a wallet', () => {
  it('connects on devnet when the wallet accepts devnet', async () => {
    const s = sdk('ok')
    expect((await connectWithFallback(s, base, DEVNET)).chain).toBe(DEVNET)
    expect(s.asked).toEqual([DEVNET])
  })

  it('asks for mainnet, to sign only, when the wallet turns devnet down (Phantom not in devnet mode)', async () => {
    const s = sdk('authorization-declined', 'ok')
    const next = await connectWithFallback(s, base, DEVNET)
    expect(s.asked).toEqual([DEVNET, FALLBACK_WALLET_CHAIN])
    expect(mustSignOnly(next, DEVNET)).toBe(true)
    expect(usableChain(next, DEVNET)).toBe(true)
  })

  it('sends the request once more when the wallet lost it while being unlocked', async () => {
    const s = sdk('association-failed', 'ok')
    expect((await connectWithFallback(s, base, DEVNET)).chain).toBe(DEVNET)
    expect(s.asked).toEqual([DEVNET, DEVNET])
  })

  it('handles both: lost while unlocking, then devnet turned down', async () => {
    const s = sdk('association-failed', 'authorization-declined', 'ok')
    expect((await connectWithFallback(s, base, DEVNET)).chain).toBe(FALLBACK_WALLET_CHAIN)
  })

  it('passes on a real no, a cancel, a missing wallet, or a wallet that never answers', async () => {
    await expect(
      connectWithFallback(sdk('authorization-declined', 'authorization-declined'), base, DEVNET),
    ).rejects.toMatchObject({ code: 'authorization-declined' })
    await expect(connectWithFallback(sdk('cancelled'), base, DEVNET)).rejects.toMatchObject({ code: 'cancelled' })
    await expect(connectWithFallback(sdk('no-wallet-found'), base, DEVNET)).rejects.toMatchObject({
      code: 'no-wallet-found',
    })
    const s = sdk('association-failed', 'association-failed')
    await expect(connectWithFallback(s, base, DEVNET)).rejects.toMatchObject({ code: 'association-failed' })
    expect(s.connect).toHaveBeenCalledTimes(2)
  })

  it('keeps a devnet connection able to send itself, and ignores one on any other chain', () => {
    expect(mustSignOnly(auth(DEVNET), DEVNET)).toBe(false)
    expect(usableChain(auth('solana:testnet'), DEVNET)).toBe(false)
    expect(usableChain(null, DEVNET)).toBe(false)
  })
})
