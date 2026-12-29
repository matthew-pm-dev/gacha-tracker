import { pieceKey, sharedChanges, type PieceFacts, type SharedChange } from '../calc/loadouts'
import { putSet, type CustomSet } from '../calc/customsets'
import type { GameId } from '../games/types'
import { newId } from '../lib/id'
import { db } from './db'
import { updateGameSetting } from './settings'
import type { GearPiece, Loadout, RosterEntry } from './types'

/** Removes pieces no build has any more. */
async function dropUnused(gameId: GameId) {
  const used = new Set((await db.loadouts.where('gameId').equals(gameId).toArray()).flatMap((l) => Object.values(l.pieces)))
  await db.gear.where('gameId').equals(gameId).filter((p) => !used.has(p.id)).delete()
}

/**
 * Saves a build, new or changed. A piece that's already known is used again instead of kept twice. Returns the
 * replaced pieces that other builds still have.
 */
export async function saveLoadout(gameId: GameId, build: { id?: string; character: string; element?: string; name: string }, pieces: PieceFacts[]): Promise<SharedChange[]> {
  return db.transaction('rw', db.loadouts, db.gear, async () => {
    const now = new Date().toISOString()
    const known = new Map((await db.gear.where('gameId').equals(gameId).toArray()).map((p) => [pieceKey(p), p.id]))
    const ids: Record<string, string> = {}
    for (const p of pieces) {
      let id = known.get(pieceKey(p))
      if (!id) {
        id = newId()
        await db.gear.add({ ...p, id, gameId, createdAt: now })
        known.set(pieceKey(p), id)
      }
      ids[p.slot] = id
    }
    const before = build.id ? await db.loadouts.get(build.id) : undefined
    const after: Loadout = { ...before, id: before?.id ?? newId(), gameId, character: build.character, element: build.element ?? before?.element, name: build.name, pieces: ids, createdAt: before?.createdAt ?? now, updatedAt: now }
    await db.loadouts.put(after)
    const shared = sharedChanges(before, after, await db.loadouts.where('gameId').equals(gameId).toArray())
    await dropUnused(gameId)
    return shared
  })
}

/** Puts the new pieces in the other builds that had the old ones too. */
export async function applyShared(gameId: GameId, changes: SharedChange[]) {
  await db.transaction('rw', db.loadouts, db.gear, async () => {
    for (const c of changes)
      for (const { id } of c.in) {
        const l = await db.loadouts.get(id)
        if (l?.pieces[c.slot] === c.from) await db.loadouts.put({ ...l, pieces: { ...l.pieces, [c.slot]: c.to }, updatedAt: new Date().toISOString() })
      }
    await dropUnused(gameId)
  })
}

/** `element`: for a character who can change theirs. A build that goes to another one comes last there. */
export async function renameLoadout(l: Loadout, name: string, element = l.element) {
  await db.loadouts.update(l.id, { name, element, ...(element !== l.element && { order: undefined }), updatedAt: new Date().toISOString() })
}

/** Puts a character's builds in this order. Not a change to the builds themselves, so `updatedAt` stays. */
export async function orderLoadouts(ids: string[]) {
  await db.transaction('rw', db.loadouts, async () => {
    for (const [order, id] of ids.entries()) await db.loadouts.update(id, { order })
  })
}

/** Another build with the same pieces. It comes last, like any new one. */
export async function duplicateLoadout(l: Loadout, name: string, element = l.element) {
  const now = new Date().toISOString()
  await db.loadouts.add({ ...l, id: newId(), name, element, order: undefined, createdAt: now, updatedAt: now })
}

export async function deleteLoadout(l: Loadout): Promise<{ loadout: Loadout; pieces: GearPiece[] }> {
  return db.transaction('rw', db.loadouts, db.gear, async () => {
    const pieces = (await db.gear.bulkGet(Object.values(l.pieces))).filter((p) => p !== undefined)
    await db.loadouts.delete(l.id)
    await dropUnused(l.gameId)
    return { loadout: l, pieces }
  })
}

export async function restoreLoadout({ loadout, pieces }: { loadout: Loadout; pieces: GearPiece[] }) {
  await db.transaction('rw', db.loadouts, db.gear, async () => {
    await db.gear.bulkPut(pieces)
    await db.loadouts.put(loadout)
  })
}

const rosterId = (gameId: GameId, character: string) => `${gameId}:${character}`

/** Changes what's kept about a character, and puts them on the roster if they aren't there. */
async function updateRoster(gameId: GameId, character: string, change: (r: RosterEntry) => Partial<RosterEntry>) {
  await db.transaction('rw', db.roster, async () => {
    const id = rosterId(gameId, character)
    const old = (await db.roster.get(id)) ?? { id, gameId, character, createdAt: new Date().toISOString() }
    await db.roster.put({ ...old, ...change(old) })
  })
}

export const addToRoster = (gameId: GameId, character: string) => updateRoster(gameId, character, () => ({}))

export const setPinned = (gameId: GameId, character: string, pinned: boolean) => updateRoster(gameId, character, () => ({ pinned }))

/** For a character who can change their element: the one that's open, and who the player chose to be. */
export const setElement = (gameId: GameId, character: string, element: string) => updateRoster(gameId, character, () => ({ element }))
export const setLook = (gameId: GameId, character: string, look: string) => updateRoster(gameId, character, () => ({ look }))

/** Remembers which substats the game recommends for a character. What was seen last counts: the game can change its mind. */
export const learnRecommended = (gameId: GameId, character: string, seen: Record<string, boolean>, element?: string) =>
  updateRoster(gameId, character, (r) => (element ? { recommendedFor: { ...r.recommendedFor, [element]: { ...r.recommendedFor?.[element], ...seen } } } : { recommended: { ...r.recommended, ...seen } }))

/** Takes a character off the roster, with these builds of theirs. */
export async function removeFromRoster(gameId: GameId, character: string, builds: Loadout[] = []) {
  await db.transaction('rw', db.roster, db.loadouts, db.gear, async () => {
    await db.roster.delete(rosterId(gameId, character))
    await db.loadouts.bulkDelete(builds.map((b) => b.id))
    await dropUnused(gameId)
  })
}

/** Saves a set of the player's own. Pieces have their set's name, so a new name goes to them too. */
export async function saveCustomSet(gameId: GameId, set: CustomSet) {
  await db.transaction('rw', db.settings, db.gear, async () => {
    let before: string | undefined
    await updateGameSetting(gameId, 'customSets', (all) => {
      before = all.find((s) => s.id === set.id)?.name
      return putSet(all, set)
    })
    if (before && before !== set.name) await db.gear.where('gameId').equals(gameId).filter((p) => p.set === before).modify({ set: set.name })
  })
}

/** Deletes a set of the player's own. `withPieces`: also takes its artifacts out of all builds. Otherwise they keep its name. */
export async function deleteCustomSet(gameId: GameId, set: Pick<CustomSet, 'id' | 'name'>, withPieces = false) {
  await db.transaction('rw', db.settings, db.loadouts, db.gear, async () => {
    await updateGameSetting(gameId, 'customSets', (all) => all.filter((s) => s.id !== set.id))
    if (!withPieces) return
    const gone = new Set((await db.gear.where('gameId').equals(gameId).filter((p) => p.set === set.name).toArray()).map((p) => p.id))
    for (const l of await db.loadouts.where('gameId').equals(gameId).toArray()) {
      const pieces = Object.fromEntries(Object.entries(l.pieces).filter(([, id]) => !gone.has(id)))
      if (Object.keys(pieces).length < Object.keys(l.pieces).length) await db.loadouts.put({ ...l, pieces, updatedAt: new Date().toISOString() })
    }
    await dropUnused(gameId)
  })
}

/** Adds a piece to a set of the player's own, unless it has one for that slot by now. */
export const fillCustomSet = (gameId: GameId, id: string, { slot, name }: { slot: string; name: string }) =>
  updateGameSetting(gameId, 'customSets', (all) => all.map((s) => (s.id === id && !s.pieces[slot] ? { ...s, pieces: { ...s.pieces, [slot]: name } } : s)))
