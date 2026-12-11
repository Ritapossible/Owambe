import { describe, expect, it, vi } from 'vitest'
import { createFallbackTransport, hostOf, rpcAddresses, RpcUnreachableError } from './rpc-fallback'
import { formatError, isNetworkError, NETWORK_MESSAGE } from './format-error'

const payload = { jsonrpc: '2.0', id: 1, method: 'getSlot', params: [] }
const dnsError = () =>
  new TypeError(
    'fetch failed: java.net.UnknownHostException: Unable to resolve host "api.devnet.solana.com": No address associated with hostname',
  )

describe('createFallbackTransport', () => {
  it('uses the first address when it answers', async () => {
    const a = vi.fn(async () => 1)
    const b = vi.fn(async () => 2)
    const t = createFallbackTransport([
      { url: 'https://a.test', transport: a as never },
      { url: 'https://b.test', transport: b as never },
    ])
    expect(await t({ payload })).toBe(1)
    expect(b).not.toHaveBeenCalled()
    expect(t.currentUrl()).toBe('https://a.test')
  })

  it('moves to the next address on a network error and starts there next time', async () => {
    const a = vi.fn(async () => {
      throw dnsError()
    })
    const b = vi.fn(async () => 2)
    const t = createFallbackTransport([
      { url: 'https://a.test', transport: a as never },
      { url: 'https://b.test', transport: b as never },
    ])
    expect(await t({ payload })).toBe(2)
    expect(t.currentUrl()).toBe('https://b.test')
    await t({ payload })
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(2)
  })

  it('gives up with a plain message once the time runs out', async () => {
    let clock = 0
    const fail = vi.fn(async () => {
      clock += 1_000
      throw dnsError()
    })
    const t = createFallbackTransport(
      [
        { url: 'https://a.test', transport: fail as never },
        { url: 'https://b.test', transport: fail as never },
      ],
      {
        totalTimeoutMs: 5_000,
        now: () => clock,
        sleep: async (ms) => {
          clock += ms
        },
      },
    )
    const error = await t({ payload }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(RpcUnreachableError)
    expect((error as Error).message).toBe(NETWORK_MESSAGE)
    expect(((error as Error).cause as Error).message).toMatch(/UnknownHostException/)
    // It went round more than once before giving up.
    expect(fail.mock.calls.length).toBeGreaterThan(2)
  })

  it('stops an address that never answers and tries the next', async () => {
    const hang = vi.fn(
      ({ signal }: { signal: AbortSignal }) =>
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
    )
    const b = vi.fn(async () => 'ok')
    const t = createFallbackTransport(
      [
        { url: 'https://a.test', transport: hang as never },
        { url: 'https://b.test', transport: b as never },
      ],
      { attemptTimeoutMs: 20 },
    )
    expect(await t({ payload })).toBe('ok')
  })

  it('passes the caller’s own abort straight through', async () => {
    const controller = new AbortController()
    const a = vi.fn(async () => {
      controller.abort()
      throw new Error('aborted by caller')
    })
    const b = vi.fn(async () => 2)
    const t = createFallbackTransport([
      { url: 'https://a.test', transport: a as never },
      { url: 'https://b.test', transport: b as never },
    ])
    await expect(t({ payload, signal: controller.signal })).rejects.toThrow('aborted by caller')
    expect(b).not.toHaveBeenCalled()
  })
})

describe('rpc addresses', () => {
  it('keeps the first address first and drops repeats', () => {
    expect(rpcAddresses('https://a.test', ['https://a.test', ' https://b.test ', ''])).toEqual([
      'https://a.test',
      'https://b.test',
    ])
    expect(hostOf('https://owambe-proxy.vercel.app/api/rpc')).toBe('owambe-proxy.vercel.app')
  })
})

describe('formatError', () => {
  it('turns Android network errors into plain words', () => {
    expect(isNetworkError(dnsError())).toBe(true)
    expect(formatError(dnsError())).toBe(NETWORK_MESSAGE)
    expect(formatError(new Error('Network request failed'))).toBe(NETWORK_MESSAGE)
    expect(formatError(new Error('outer', { cause: new Error('java.net.SocketTimeoutException') }))).toBe(
      NETWORK_MESSAGE,
    )
  })

  it('keeps other errors as they are', () => {
    expect(isNetworkError(new Error('User rejected the request'))).toBe(false)
    expect(formatError(new Error('User rejected the request'))).toBe('User rejected the request')
    expect(
      formatError(new Error('The transaction did not confirm in time. Check your connection and try again.')),
    ).toMatch(/did not confirm/)
    expect(formatError(null)).toBe('Unknown error occurred')
  })
})
