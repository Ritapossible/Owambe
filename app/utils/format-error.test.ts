import { describe, expect, it } from 'vitest'
import { formatError, NETWORK_MESSAGE } from './format-error'

describe('formatError', () => {
  it('calls an RPC HTTP error (kit code 8100002) network trouble, not a Solana refusal', () => {
    const http = Object.assign(new Error('Solana error #8100002'), { context: { __code: 8100002, statusCode: 400 } })
    const unreachable = Object.assign(new Error(NETWORK_MESSAGE, { cause: http }), { name: 'RpcUnreachableError' })
    expect(formatError(unreachable)).toBe(NETWORK_MESSAGE)
    expect(formatError(http)).toBe(NETWORK_MESSAGE)
  })
})
