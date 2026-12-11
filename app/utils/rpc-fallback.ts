import type { RpcTransport } from '@solana/kit'
import { NETWORK_MESSAGE } from './format-error'

/** One RPC address and the transport that talks to it. */
export type RpcEndpoint = { url: string; transport: RpcTransport }

export type FallbackOptions = {
  /** Longest one try at one address may take. */
  attemptTimeoutMs?: number
  /** Longest one request may take across every address and retry. */
  totalTimeoutMs?: number
  /** Pause after every address has failed once, before going round again. */
  roundPauseMs?: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

/** Every address failed. The message is the one people see; `cause` keeps the last real error. */
export class RpcUnreachableError extends Error {
  constructor(cause: unknown) {
    super(NETWORK_MESSAGE, { cause })
    this.name = 'RpcUnreachableError'
  }
}

export type FallbackTransport = RpcTransport & {
  /** The address that answered last, so the wallet check can show which one is in use. */
  currentUrl(): string
}

/**
 * A transport that tries each RPC address in turn. A request that fails to get an answer (no DNS, a
 * VPN in the way, a timeout, an HTTP error) moves on to the next address and keeps going round until
 * `totalTimeoutMs` runs out. An address that answers becomes the first one tried next time.
 *
 * Only transport failures move on. An answer that carries a JSON-RPC error (a failed simulation, a
 * bad parameter) is a real answer and goes straight back to the caller. Sending the same signed
 * transaction to a second address is safe: it has the same signature, so it can land only once.
 */
export function createFallbackTransport(endpoints: RpcEndpoint[], options: FallbackOptions = {}): FallbackTransport {
  if (!endpoints.length) throw new Error('No RPC address is set')
  const attemptTimeoutMs = options.attemptTimeoutMs ?? 8_000
  const totalTimeoutMs = options.totalTimeoutMs ?? 20_000
  const roundPauseMs = options.roundPauseMs ?? 1_000
  const now = options.now ?? Date.now
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  let preferred = 0

  const transport = (async (config) => {
    const deadline = now() + totalTimeoutMs
    let lastError: unknown = new Error('No RPC address answered')
    for (let round = 0; ; round++) {
      for (let step = 0; step < endpoints.length; step++) {
        const index = (preferred + step) % endpoints.length
        const left = deadline - now()
        if (left <= 0) throw new RpcUnreachableError(lastError)
        const attempt = withTimeout(config.signal, Math.min(attemptTimeoutMs, left))
        try {
          const response = await endpoints[index]!.transport({ ...config, signal: attempt.signal })
          preferred = index
          return response
        } catch (error) {
          // The caller gave up: stop, and don't dress it up as a network problem.
          if (config.signal?.aborted) throw error
          lastError = attempt.timedOut() ? new Error(`No answer from ${hostOf(endpoints[index]!.url)} in time`) : error
        } finally {
          attempt.clear()
        }
      }
      const left = deadline - now()
      if (left <= 0) throw new RpcUnreachableError(lastError)
      await sleep(Math.min(roundPauseMs * (round + 1), left))
    }
  }) as FallbackTransport
  transport.currentUrl = () => endpoints[preferred]!.url
  return transport
}

/** An AbortSignal that fires when the caller's does or after `ms`, whichever comes first. */
function withTimeout(parent: AbortSignal | undefined, ms: number) {
  const controller = new AbortController()
  let timedOut = false
  const onAbort = () => controller.abort(parent?.reason)
  if (parent?.aborted) controller.abort(parent.reason)
  else parent?.addEventListener('abort', onAbort)
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new Error('timeout'))
  }, ms)
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    clear() {
      clearTimeout(timer)
      parent?.removeEventListener('abort', onAbort)
    },
  }
}

export function hostOf(url: string): string {
  const match = /^[a-z]+:\/\/([^/?#]+)/i.exec(url)
  return match ? match[1]! : url
}

/** The first address, then each backup once, in order. */
export function rpcAddresses(first: string, backups: readonly string[]): string[] {
  return [...new Set([first, ...backups].map((url) => url.trim()).filter(Boolean))]
}
