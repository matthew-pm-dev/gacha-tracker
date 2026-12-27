import { pieceKey, sharedChanges, type PieceFacts, type SharedChange } from '../calc/loadouts'
import type { GameId } from '../games/types'
import { newId } from '../lib/id'
import { db } from './db'
import type { GearPiece, Loadout } from './types'

/** Removes pieces no build has any more. */
async function dropUnused(gameId: GameId) {
  const used = new Set((await db.loadouts.where('gameId').equals(gameId).toArray()).flatMap((l) => Object.values(l.pieces)))
  await db.gear.where('gameId').equals(gameId).filter((p) => !used.has(p.id)).delete()
}

/**
 * Saves a build, new or changed. A piece that's already known is used again instead of kept twice. Returns the
 * replaced pieces that other builds still have.
 */
export async function saveLoadout(gameId: GameId, build: { id?: string; character: string; name: string }, pieces: PieceFacts[]): Promise<SharedChange[]> {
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
    const after: Loadout = { id: before?.id ?? newId(), gameId, character: build.character, name: build.name, pieces: ids, createdAt: before?.createdAt ?? now, updatedAt: now }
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
