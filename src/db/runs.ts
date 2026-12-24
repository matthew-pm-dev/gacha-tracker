import { db } from './db'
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
