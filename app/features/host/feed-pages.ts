/** One row of getSignaturesForAddress, as much of it as the feed needs. */
export type SignatureRow<S extends string = string> = {
  signature: S
  blockTime?: bigint | number | null
  err: unknown
}

export type PageRequest<S extends string = string> = { limit: number; until?: S; before?: S }

/**
 * Every signature newer than `until`, newest first, across as many pages as it takes.
 *
 * RPC answers at most `limit` signatures a call, so a busy party (or a celebrant who opens the app
 * late) can have more new notes than one page holds. Pages back with `before` until a page comes
 * back short, reaches `until`, or reaches a signature from before the party (`sinceSec`).
 * `maxPages` only stops a runaway account from looping forever.
 */
export async function fetchNewSignatures<S extends string>(
  getPage: (req: PageRequest<S>) => Promise<readonly SignatureRow<S>[]>,
  opts: { until?: S; sinceSec?: number; limit?: number; maxPages?: number } = {},
): Promise<SignatureRow<S>[]> {
  const limit = opts.limit ?? 100
  const maxPages = opts.maxPages ?? 50
  const all: SignatureRow<S>[] = []
  let before: S | undefined
  for (let page = 0; page < maxPages; page += 1) {
    const rows = await getPage({ limit, until: opts.until, before })
    all.push(...rows)
    if (rows.length < limit) break
    const last = rows[rows.length - 1]!
    if (opts.sinceSec !== undefined && last.blockTime !== null && last.blockTime !== undefined) {
      if (Number(last.blockTime) < opts.sinceSec) break
    }
    before = last.signature
  }
  return all
}

/** Returned by a reader when RPC lists a signature but can't return its transaction yet. */
export const NOT_YET = Symbol('not yet')

/**
 * Reads new signatures oldest first and says how far it got. It stops at the first transaction RPC
 * can't return yet (getSignaturesForAddress can list a signature a moment before getTransaction
 * serves it), so that note and everything after it are read again on the next poll instead of
 * being skipped for good. `newest` is the last signature fully handled, or undefined if none was.
 */
export async function readInOrder<S extends string, T>(
  newestFirst: readonly SignatureRow<S>[],
  read: (row: SignatureRow<S>) => Promise<T | null | typeof NOT_YET>,
): Promise<{ items: T[]; newest: S | undefined }> {
  const items: T[] = []
  let newest: S | undefined
  for (const row of [...newestFirst].reverse()) {
    const result = await read(row)
    if (result === NOT_YET) break
    if (result !== null) items.push(result)
    newest = row.signature
  }
  return { items, newest }
}
