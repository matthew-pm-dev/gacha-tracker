import { mergeEntries, splitEntry } from '../calc/entries'
import { createSnapshot } from './backup'
import { db } from './db'
import { getGameSetting, setGameSetting } from './settings'
import type { Banner } from './types'

// A banner picked for live logging is only saved once something is pulled on it.

/** Changes a run, saving it first if it isn't yet (its first pull). */
export function saveRun(run: Banner, changes: Partial<Pick<Banner, 'pulls'>> = {}): Promise<void> {
  return db.transaction('rw', db.banners, async () => {
    const saved = await db.banners.get(run.id)
    await db.banners.put({ ...(saved ?? run), ...changes, updatedAt: new Date().toISOString() })
  })
}

/** Removes a run again when nothing is left on it: no counted pulls and no logged (free) ones. */
export function dropEmptyRun(runId: string): Promise<void> {
  return db.transaction('rw', db.banners, db.pulls, async () => {
    const run = await db.banners.get(runId)
    if (!run || run.pulls > 0) return
    if (await db.pulls.where('bannerId').equals(runId).count()) return
    await db.banners.delete(runId)
  })
}

const MERGE_REASON = 'Before merging entries of a banner'

/**
 * Merges a banner's entries (ids, oldest first) into the first one. False if one is gone by now. Takes a restore
 * point first (one a day), unless `quiet`: for an entry joining ones the user merged before, which would push out the others.
 */
export async function mergeRuns(ids: string[], quiet = false): Promise<boolean> {
  if (!quiet) {
    // One a day: it's easy to go back and forth, and only the last few restore points are kept.
    const today = db.snapshots.where('createdAt').startsWith(new Date().toISOString().slice(0, 10))
    if (!(await today.filter((s) => s.reason === MERGE_REASON).count())) await createSnapshot(MERGE_REASON)
  }
  return db.transaction('rw', db.banners, db.pulls, async () => {
    const runs = (await db.banners.bulkGet(ids)).filter((r): r is Banner => !!r)
    if (runs.length < 2 || runs.length !== ids.length) return false
    const pulls = await db.pulls.where('bannerId').anyOf(ids).toArray()
    const after = mergeEntries(runs, pulls, new Date().toISOString())
    await db.banners.put(after.run)
    await db.banners.bulkDelete(ids.slice(1))
    await db.pulls.bulkPut(after.pulls)
    return true
  })
}

/**
 * Takes a merged entry apart again, with everything pulled since. Returns the ids, oldest first. The banner
 * isn't offered for merging anymore: the user just chose to see its parts.
 */
export function splitRun(id: string): Promise<string[]> {
  return db.transaction('rw', db.banners, db.pulls, db.settings, async () => {
    const run = await db.banners.get(id)
    if (!run?.joined?.length) return run ? [id] : []
    const after = splitEntry(run, await db.pulls.where('bannerId').equals(id).toArray(), new Date().toISOString())
    await db.banners.bulkPut(after.runs)
    await db.pulls.bulkPut(after.pulls)
    const kept = await getGameSetting(run.gameId, 'pullsKeptApart')
    if (!kept.includes(id)) await setGameSetting(run.gameId, 'pullsKeptApart', [...kept, id])
    return after.runs.map((r) => r.id)
  })
}
