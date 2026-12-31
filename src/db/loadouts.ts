import { betaName } from '../calc/beta'
import { addWorn, copyInTeams } from '../calc/conflicts'
import { factsOf, pieceKey, sharedChanges, type PieceFacts, type SharedChange } from '../calc/loadouts'
import type { GameId } from '../games/types'
import { newId } from '../lib/id'
import { db } from './db'
import { updateGameSetting } from './settings'
import type { GearPiece, Loadout, RosterEntry } from './types'

/** Removes pieces no build has any more. */
export async function dropUnused(gameId: GameId) {
  const used = new Set((await db.loadouts.where('gameId').equals(gameId).toArray()).flatMap((l) => Object.values(l.pieces)))
  await db.gear.where('gameId').equals(gameId).filter((p) => !used.has(p.id)).delete()
}

/**
 * Saves a build, new or changed. A piece that's already known is used again instead of kept twice. Returns the
 * replaced pieces that other builds still have.
 * `beta`: in beta mode. What's new gets the tag, and changing a live build makes a tagged copy, so the live one stays
 * whole. Without it, a tagged piece that's read again is on the live account too, and loses the tag.
 */
export async function saveLoadout(gameId: GameId, build: { id?: string; character: string; element?: string; name: string }, pieces: PieceFacts[], beta = false): Promise<SharedChange[]> {
  return db.transaction('rw', db.loadouts, db.gear, db.settings, async () => {
    const now = new Date().toISOString()
    const old = build.id ? await db.loadouts.get(build.id) : undefined
    const copy = beta && old && !old.beta
    const before = copy ? undefined : old
    const known = new Map((await db.gear.where('gameId').equals(gameId).toArray()).map((p) => [pieceKey(p), p.id]))
    const ids: Record<string, string> = {}
    for (const p of pieces) {
      let id = known.get(pieceKey(p))
      if (!id) {
        id = newId()
        await db.gear.add({ ...factsOf(p), id, gameId, createdAt: now, ...(beta && { beta }) })
        known.set(pieceKey(p), id)
      } else if (!beta && old?.pieces[p.slot] !== id) await db.gear.update(id, { beta: undefined })
      ids[p.slot] = id
    }
    const all = await db.loadouts.where('gameId').equals(gameId).toArray()
    const after: Loadout = { ...before, id: before?.id ?? newId(), gameId, character: build.character, element: build.element ?? old?.element, name: copy ? betaName(build.name, all.filter((l) => l.character === build.character).map((l) => l.name)) : build.name, pieces: ids, createdAt: before?.createdAt ?? now, updatedAt: now, ...(beta && { beta }) }
    await db.loadouts.put(after)
    if (copy) await updateGameSetting(gameId, 'teams', (teams) => copyInTeams(teams, old.id, after.id))
    // A change on one account isn't one on the other.
    const shared = sharedChanges(before, after, all.filter((l) => !l.beta === !after.beta))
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

/** Another build with the same pieces. It comes last, like any new one. In beta mode (`beta`), it's for the beta. */
export async function duplicateLoadout(l: Loadout, name: string, element = l.element, beta = false) {
  const now = new Date().toISOString()
  await db.loadouts.add({ ...l, id: newId(), name, element, order: undefined, createdAt: now, updatedAt: now, ...(beta && { beta }) })
}

export async function deleteLoadout(l: Loadout): Promise<{ loadout: Loadout; pieces: GearPiece[] }> {
  return db.transaction('rw', db.loadouts, db.gear, async () => {
    const pieces = (await db.gear.bulkGet(Object.values(l.pieces))).filter((p) => p !== undefined)
    await db.loadouts.delete(l.id)
    await dropUnused(l.gameId)
    return { loadout: l, pieces }
  })
}

/** Empties one slot of a build. Returns what `restoreLoadout` needs to undo it. */
export async function removePiece(l: Loadout, slot: string): Promise<{ loadout: Loadout; pieces: GearPiece[] }> {
  return db.transaction('rw', db.loadouts, db.gear, async () => {
    const pieces = (await db.gear.bulkGet(Object.values(l.pieces))).filter((p) => p !== undefined)
    await db.loadouts.update(l.id, { pieces: Object.fromEntries(Object.entries(l.pieces).filter(([s]) => s !== slot)), updatedAt: new Date().toISOString() })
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

/** `beta`: someone new gets the tag. Without it, whoever has it loses it: they're wanted on the live account too. */
export const addToRoster = (gameId: GameId, character: string, beta = false) =>
  db.transaction('rw', db.roster, async () => {
    const isNew = !(await db.roster.get(rosterId(gameId, character)))
    await updateRoster(gameId, character, () => (beta ? (isNew ? { beta } : {}) : { beta: undefined }))
  })

export const setPinned = (gameId: GameId, character: string, pinned: boolean) => updateRoster(gameId, character, () => ({ pinned }))

/** For a character who can change their element: the one that's open, and who the player chose to be. */
export const setElement = (gameId: GameId, character: string, element: string) => updateRoster(gameId, character, () => ({ element }))
export const setLook = (gameId: GameId, character: string, look: string) => updateRoster(gameId, character, () => ({ look }))

/** Remembers which substats the game recommends for a character. What was seen last counts: the game can change its mind. */
export const learnRecommended = (gameId: GameId, character: string, seen: Record<string, boolean>, element?: string) =>
  updateRoster(gameId, character, (r) => (element ? { recommendedFor: { ...r.recommendedFor, [element]: { ...r.recommendedFor?.[element], ...seen } } } : { recommended: { ...r.recommended, ...seen } }))

/** Remembers that someone was seen wearing an artifact, to warn before it's taken off them again. */
export const rememberWorn = (gameId: GameId, { id: piece, slot }: Pick<GearPiece, 'id' | 'slot'>, by: string, beta = false) =>
  updateGameSetting(gameId, 'justEquipped', (list) => addWorn(list, { piece, slot, by, at: new Date().toISOString(), ...(beta && { beta }) }))

/** Takes a character off the roster, with these builds of theirs. */
export async function removeFromRoster(gameId: GameId, character: string, builds: Loadout[] = []) {
  await db.transaction('rw', db.roster, db.loadouts, db.gear, async () => {
    await db.roster.delete(rosterId(gameId, character))
    await db.loadouts.bulkDelete(builds.map((b) => b.id))
    await dropUnused(gameId)
  })
}
