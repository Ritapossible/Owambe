import { describe, expect, it, vi } from 'vitest'
import { fetchNewSignatures, NOT_YET, PageRequest, readInOrder, SignatureRow } from './feed-pages'

/** A fake account history, newest first: sig249 … sig0, one per second from blockTime 1000. */
function history(count: number) {
  const rows: SignatureRow[] = []
  for (let i = count - 1; i >= 0; i -= 1) rows.push({ signature: `sig${i}`, blockTime: 1000 + i, err: null })
  const getPage = vi.fn(async ({ limit, until, before }: PageRequest) => {
    let start = before ? rows.findIndex((r) => r.signature === before) + 1 : 0
    const stop = until ? rows.findIndex((r) => r.signature === until) : rows.length
    const end = Math.min(stop, start + limit)
    return rows.slice(start, Math.max(start, end))
  })
  return { rows, getPage }
}

describe('fetchNewSignatures', () => {
  it('pages back past the first 100 so a long party keeps every note', async () => {
    const { getPage } = history(250)
    const sigs = await fetchNewSignatures(getPage, { limit: 100 })
    expect(sigs).toHaveLength(250)
    expect(sigs[0]?.signature).toBe('sig249')
    expect(sigs.at(-1)?.signature).toBe('sig0')
    expect(getPage).toHaveBeenCalledTimes(3)
    expect(getPage.mock.calls[1]?.[0]).toMatchObject({ before: 'sig150' })
  })

  it('stops at the party start instead of reading the whole account', async () => {
    const { getPage } = history(250)
    const sigs = await fetchNewSignatures(getPage, { limit: 100, sinceSec: 1200 })
    expect(getPage).toHaveBeenCalledTimes(1)
    expect(sigs.every((s) => Number(s.blockTime) >= 1150)).toBe(true)
  })

  it('pages between the newest signature already seen and now', async () => {
    const { getPage } = history(250)
    const sigs = await fetchNewSignatures(getPage, { limit: 100, until: 'sig20' })
    expect(sigs).toHaveLength(229) // sig249 … sig21
    expect(sigs.at(-1)?.signature).toBe('sig21')
    expect(getPage.mock.calls.every(([req]) => req.until === 'sig20')).toBe(true)
  })

  it('never loops forever', async () => {
    const getPage = vi.fn(async ({ limit }: PageRequest) =>
      Array.from({ length: limit }, (_, i) => ({ signature: `x${i}`, blockTime: null, err: null })),
    )
    await fetchNewSignatures(getPage, { limit: 10, maxPages: 4 })
    expect(getPage).toHaveBeenCalledTimes(4)
  })
})

describe('readInOrder', () => {
  const rows = (n: number): SignatureRow[] =>
    Array.from({ length: n }, (_, i) => ({ signature: `sig${n - 1 - i}`, err: null }))

  it('reads oldest first and reports the newest signature handled', async () => {
    const seen: string[] = []
    const result = await readInOrder(rows(3), async (r) => (seen.push(r.signature), r.signature))
    expect(seen).toEqual(['sig0', 'sig1', 'sig2'])
    expect(result).toEqual({ items: ['sig0', 'sig1', 'sig2'], newest: 'sig2' })
  })

  it('stops at a transaction RPC cannot serve yet, so that note is read again next poll', async () => {
    const pending = new Set(['sig1'])
    const read = async (r: SignatureRow) => (pending.has(r.signature) ? NOT_YET : r.signature)
    const first = await readInOrder(rows(3), read)
    expect(first).toEqual({ items: ['sig0'], newest: 'sig0' })

    // Next poll: only signatures newer than sig0 come back, and sig1 is now served.
    pending.clear()
    const second = await readInOrder(rows(3).slice(0, 2), read)
    expect(second).toEqual({ items: ['sig1', 'sig2'], newest: 'sig2' })
  })

  it('keeps what it read when one read is refused, so the next poll carries on from there', async () => {
    const read = async (r: SignatureRow) => {
      if (r.signature === 'sig2') throw new Error('HTTP error (429): Too Many Requests')
      return r.signature
    }
    const result = await readInOrder(rows(4), read)
    expect(result.items).toEqual(['sig0', 'sig1'])
    expect(result.newest).toBe('sig1')
    expect(result.error).toBeInstanceOf(Error)
  })

  it('pauses between reads when asked', async () => {
    const sleep = vi.fn(async () => {})
    await readInOrder(rows(3), async (r) => r.signature, { pauseMs: 150, sleep })
    expect(sleep).toHaveBeenCalledTimes(2)
  })

  it('moves past rows that hold no note, and reports nothing handled when the oldest is not served', async () => {
    expect(await readInOrder(rows(2), async () => null)).toEqual({ items: [], newest: 'sig1' })
    expect(await readInOrder(rows(2), async () => NOT_YET)).toEqual({ items: [], newest: undefined })
  })

  it('hands each item over as it is read and reports progress', async () => {
    const got: string[] = []
    const progress: string[] = []
    await readInOrder(rows(3), async (r) => (r.signature === 'sig1' ? null : r.signature), {
      onItem: (item) => got.push(item),
      onProgress: (done, total) => progress.push(`${done}/${total}`),
    })
    expect(got).toEqual(['sig0', 'sig2'])
    expect(progress).toEqual(['1/3', '2/3', '3/3'])
  })

  it('has already handed over what it read when a later read fails', async () => {
    const got: string[] = []
    const result = await readInOrder(
      rows(3),
      async (r) => {
        if (got.length === 1) throw new Error('429')
        return r.signature
      },
      { onItem: (item) => got.push(item) },
    )
    expect(got).toHaveLength(1)
    expect(result.items).toEqual(got)
    expect(result.error).toBeInstanceOf(Error)
  })
})
