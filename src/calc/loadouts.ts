// Saved builds: which pieces a character wears for a team. Pieces are kept once and shared between builds.
import type { GearPiece, Loadout } from '../db/types'
import type { GearConfig } from '../games/gear/types'

/** What a piece is, without where it's kept. */
export type PieceFacts = Omit<GearPiece, 'id' | 'gameId' | 'createdAt'>

/** Two pieces with the same of everything are taken for the same one. A rerolled piece is another piece. */
export const pieceKey = (p: PieceFacts) => [p.slot, p.set, p.main, p.stars, ...p.substats.map((s) => `${s.id}=${s.value}`)].join('|')

/** The sets of a build with how many pieces, most first. */
export function setCounts(pieces: Pick<GearPiece, 'set'>[]): [set: string, count: number][] {
  const counts = new Map<string, number>()
  for (const p of pieces) counts.set(p.set, (counts.get(p.set) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}

/** The slots in the order to go through them: pieces of the same set together, so its filter is set only once. */
export function equipOrder(cfg: GearConfig, pieces: Pick<GearPiece, 'set' | 'slot'>[]): string[] {
  const sets = setCounts(pieces).map(([set]) => set)
  const at = (slot: string) => cfg.slots.findIndex((s) => s.id === slot)
  return [...pieces].sort((a, b) => sets.indexOf(a.set) - sets.indexOf(b.set) || at(a.slot) - at(b.slot)).map((p) => p.slot)
}

/** The name read most often: one of five can have a snowflake over it. */
export function likelyName(read: string[]): string {
  const counts = new Map<string, number>()
  for (const name of read) if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

export interface SharedChange {
  slot: string
  from: string
  to: string
  /** Other builds that still have the piece that was replaced. */
  in: Loadout[]
}

/** Pieces a build no longer has in a slot, but other builds still do: those may need the new one too. */
export function sharedChanges(before: Loadout | undefined, after: Loadout, all: Loadout[]): SharedChange[] {
  if (!before) return []
  return Object.entries(after.pieces).flatMap(([slot, to]) => {
    const from = before.pieces[slot]
    if (!from || from === to) return []
    const others = all.filter((l) => l.id !== after.id && l.pieces[slot] === from)
    return others.length ? [{ slot, from, to, in: others }] : []
  })
}
