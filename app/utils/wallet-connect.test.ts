import { describe, expect, it, vi } from 'vitest'
import { withWalletRetry } from './wallet-connect'

const fail = (code: string) => Object.assign(new Error(code), { name: 'SeekerConnectError', code })

/** A wallet request that answers with each outcome in turn. */
function request(...outcomes: string[]) {
  return vi.fn(async () => {
    const next = outcomes.shift()
    if (next && next !== 'ok') throw fail(next)
    return 'signed'
  })
}

describe('asking the wallet', () => {
  it('sends a request again when Phantom refuses its own stored token (it then authorizes afresh)', async () => {
    const r = request('authorization-declined', 'ok')
    await expect(withWalletRetry(true, r)).resolves.toBe('signed')
    expect(r).toHaveBeenCalledTimes(2)
  })

  it('takes a decline without a stored token as a real no, and asks only once', async () => {
    const r = request('authorization-declined', 'ok')
    await expect(withWalletRetry(false, r)).rejects.toMatchObject({ code: 'authorization-declined' })
    expect(r).toHaveBeenCalledTimes(1)
  })

  it('declines twice in a row: passed on, not asked a third time', async () => {
    const r = request('authorization-declined', 'authorization-declined', 'ok')
    await expect(withWalletRetry(true, r)).rejects.toMatchObject({ code: 'authorization-declined' })
    expect(r).toHaveBeenCalledTimes(2)
  })

  it('sends the request once more when the wallet lost it while being unlocked', async () => {
    const r = request('association-failed', 'ok')
    await expect(withWalletRetry(false, r)).resolves.toBe('signed')
    const twice = request('association-failed', 'association-failed')
    await expect(withWalletRetry(false, twice)).rejects.toMatchObject({ code: 'association-failed' })
    expect(twice).toHaveBeenCalledTimes(2)
  })

  it('handles a lost request and a refused token in the same tap', async () => {
    const r = request('association-failed', 'authorization-declined', 'ok')
    await expect(withWalletRetry(true, r)).resolves.toBe('signed')
  })

  it('never repeats a cancel, a declined signature or a missing wallet', async () => {
    for (const c of ['cancelled', 'request-declined', 'no-wallet-found']) {
      const r = request(c, 'ok')
      await expect(withWalletRetry(true, r)).rejects.toMatchObject({ code: c })
      expect(r).toHaveBeenCalledTimes(1)
    }
  })
})
