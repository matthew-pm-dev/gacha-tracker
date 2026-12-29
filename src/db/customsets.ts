// The player's own artifact sets, and moving saved artifacts from one set to another. A piece has its set's name as text.
import { putSet, sameName, type CustomSet } from '../calc/customsets'
import { pieceKey } from '../calc/loadouts'
import type { GearSet } from '../games/gear/types'
import type { GameId } from '../games/types'
import { createSnapshot } from './backup'
import { db } from './db'
import { dropUnused } from './loadouts'
import { getGameSetting, updateGameSetting } from './settings'

const gearOf = (gameId: GameId) => db.gear.where('gameId').equals(gameId)

/** Saves a set of the player's own. Pieces have their set's name, so a new name goes to them too. */
export async function saveCustomSet(gameId: GameId, set: CustomSet) {
  await db.transaction('rw', db.settings, db.gear, async () => {
    let before: string | undefined
    await updateGameSetting(gameId, 'customSets', (all) => {
      before = all.find((s) => s.id === set.id)?.name
      return putSet(all, set)
    })
    if (before && before !== set.name) await gearOf(gameId).filter((p) => p.set === before).modify({ set: set.name })
  })
}

/** Adds a piece to a set of the player's own, unless it has one for that slot by now. */
export const fillCustomSet = (gameId: GameId, id: string, { slot, name }: { slot: string; name: string }) =>
  updateGameSetting(gameId, 'customSets', (all) => all.map((s) => (s.id === id && !s.pieces[slot] ? { ...s, pieces: { ...s.pieces, [slot]: name } } : s)))

/** Puts other pieces in the builds, by id, or nothing where there's none. */
async function replaceInBuilds(gameId: GameId, next: Map<string, string | null>) {
  for (const l of await db.loadouts.where('gameId').equals(gameId).toArray()) {
    if (!Object.values(l.pieces).some((id) => next.has(id))) continue
    const pieces = Object.fromEntries(Object.entries(l.pieces).flatMap(([slot, id]) => (next.has(id) ? (next.get(id) ? [[slot, next.get(id)!]] : []) : [[slot, id]])))
    await db.loadouts.put({ ...l, pieces, updatedAt: new Date().toISOString() })
  }
  await dropUnused(gameId)
}

/** Takes artifacts out of all builds. The builds stay, also with nothing left in them. */
export async function removePieces(gameId: GameId, ids: string[]) {
  await db.transaction('rw', db.loadouts, db.gear, () => replaceInBuilds(gameId, new Map(ids.map((id) => [id, null]))))
}

/** Puts artifacts in another set. One that's saved there already becomes the same one. */
export async function movePieces(gameId: GameId, ids: string[], to: string) {
  await db.transaction('rw', db.loadouts, db.gear, async () => {
    const known = new Map((await gearOf(gameId).toArray()).map((p) => [pieceKey(p), p.id]))
    const same = new Map<string, string | null>()
    for (const p of await db.gear.bulkGet(ids)) {
      if (!p || p.set === to) continue
      const key = pieceKey({ ...p, set: to })
      const other = known.get(key)
      if (other) same.set(p.id, other)
      else {
        await db.gear.update(p.id, { set: to })
        known.set(key, p.id)
      }
    }
    await replaceInBuilds(gameId, same)
  })
}

const idsOf = async (gameId: GameId, set: string) => (await gearOf(gameId).filter((p) => p.set === set).toArray()).map((p) => p.id)

/** Deletes a set of the player's own. `withPieces`: also takes its artifacts out of all builds. Otherwise they keep its name. */
export async function deleteCustomSet(gameId: GameId, set: Pick<CustomSet, 'id' | 'name'>, withPieces = false) {
  await db.transaction('rw', db.settings, db.loadouts, db.gear, async () => {
    await updateGameSetting(gameId, 'customSets', (all) => all.filter((s) => s.id !== set.id))
    if (withPieces) await removePieces(gameId, await idsOf(gameId, set.name))
  })
}

/** Moves everything of a set of the player's own into another set, and deletes it. Another one of theirs also gets the names it doesn't have. */
export async function mergeCustomSet(gameId: GameId, set: CustomSet, to: string) {
  await db.transaction('rw', db.settings, db.loadouts, db.gear, async () => {
    await movePieces(gameId, await idsOf(gameId, set.name), to)
    await updateGameSetting(gameId, 'customSets', (all) => all.filter((s) => s.id !== set.id).map((s) => (s.name === to ? { ...s, pieces: { ...set.pieces, ...s.pieces } } : s)))
  })
}

let adopting: Promise<unknown> = Promise.resolve()

/**
 * For sets the game's list has by now: a set of the player's own with the same name goes, and artifacts with that name
 * are of the real one. After a restore point, and only when there's something to do. Returns the sets' names.
 */
export function adoptReleased(gameId: GameId, real: GearSet[]): Promise<string[]> {
  const run = async () => {
    const mine = await getGameSetting(gameId, 'customSets')
    const names = new Set([...mine.map((s) => s.name), ...(await gearOf(gameId).toArray()).map((p) => p.set)])
    const isReal = new Set(real.map((s) => s.name))
    const found = [...names].flatMap((name) => {
      const set = isReal.has(name) ? { name } : real.find((r) => sameName(r.name, name))
      const own = mine.find((s) => s.name === name)
      return set && (own || set.name !== name) ? [{ name, own, to: set.name }] : []
    })
    if (!found.length) return []
    await createSnapshot('Before moving artifacts to a new set')
    await db.transaction('rw', db.settings, db.loadouts, db.gear, async () => {
      for (const { name, own, to } of found) {
        await movePieces(gameId, await idsOf(gameId, name), to)
        if (own) await deleteCustomSet(gameId, own)
      }
    })
    return [...new Set(found.map((f) => f.to))]
  }
  // One after the other: a second one started meanwhile then finds nothing left to do.
  const mine = adopting.then(run)
  adopting = mine.catch(() => {})
  return mine
}
