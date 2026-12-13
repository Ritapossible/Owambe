import { describe, expect, it, vi } from 'vitest'
import { Signature } from '@solana/kit'
import { waitForSignature } from './confirm'

describe('waitForSignature', () => {
  it('keeps asking when one status check fails on the network', async () => {
    let calls = 0
    const rpc = {
      getSignatureStatuses: vi.fn(() => ({
        send: async () => {
          calls += 1
          if (calls === 1) throw new Error('HTTP error (400)')
          return { value: [{ confirmationStatus: 'confirmed', err: null }] }
        },
      })),
    }
    await waitForSignature(rpc as never, 'sig' as Signature, { intervalMs: 1 })
    expect(calls).toBe(2)
  })
})
