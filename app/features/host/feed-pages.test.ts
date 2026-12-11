import { describe, expect, it, vi } from 'vitest'
import { fetchNewSignatures, PageRequest, SignatureRow } from './feed-pages'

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
