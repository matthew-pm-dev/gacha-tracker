import { similarNames } from './gear'
import { pieceKey, type PieceFacts } from './loadouts'

/** A piece as read off the game. `own`: the character on screen wears it. `wornBy`: whoever does, empty for nobody. */
export interface PieceSeen {
  piece: PieceFacts
  wornBy: string
  own: boolean
}

/** A piece picked for the new build. `wearer`: who else wears it, empty for nobody. Undefined when it's the character's own. */
export interface Picked {
  piece: PieceFacts
  wearer?: string
}

/** Saving a build, one piece after another. */
export interface Saving {
  slots: Record<string, Picked | undefined>
  /** What the character is called in the game. Undefined until it was seen, for characters the player names. */
  name?: string
  /** The slot of the last piece, which is the one open in the game. */
  open: string | null
  /** The character's own screen is open, going by the last piece worn by whoever is on it. */
  onScreen: boolean
  /** Changing a build: the piece that was clicked, until the player says to use it. */
  asked?: { slot: string; pick: Picked }
  /** A new build: the piece the game shows for an empty slot, which nobody clicked. Only added if the player says so. */
  offered?: { slot: string; pick: Picked }
}

const samePiece = (a: Picked | undefined, b: PieceFacts) => !!a && pieceKey(a.piece) === pieceKey(b)

/**
 * Puts a piece in its slot, whoever wears it: collecting pieces for a second build without putting them on is normal.
 * The last one clicked in a slot counts.
 */
export function addSeen(s: Saving, { piece, wornBy, own }: PieceSeen): Saving {
  const name = s.name ?? (own && wornBy ? wornBy : undefined)
  const theirs = wornBy ? !!name && similarNames(name, wornBy) : own
  return { name, onScreen: own ? theirs : s.onScreen, open: piece.slot, slots: { ...s.slots, [piece.slot]: { piece, wearer: theirs ? undefined : wornBy } } }
}

/**
 * Opening an empty slot: the game selects the first piece in its list by itself, so it's only offered. What was picked
 * for that slot before stays.
 */
export function offer(s: Saving, seen: PieceSeen): Saving {
  const { slot } = seen.piece
  const now = addSeen(s, seen)
  return samePiece(s.slots[slot], seen.piece) ? now : { ...now, slots: s.slots, offered: s.slots[slot] ? undefined : { slot, pick: now.slots[slot]! } }
}

/** A piece that can't be saved was clicked: the one before it isn't selected any more, so it doesn't stay. */
export const clearSlot = (s: Saving, slot: string): Saving => ({ ...s, open: slot, offered: undefined, slots: { ...s.slots, [slot]: undefined } })

/**
 * The same for a build that's being changed: a piece only goes in once the player confirms it (`accept`). Otherwise
 * whatever is open in the game would replace something. Nothing to ask about the one that's in the build already.
 */
export function askAbout(s: Saving, seen: PieceSeen): Saving {
  const { slot } = seen.piece
  const now = addSeen(s, seen)
  return { ...now, slots: s.slots, asked: samePiece(s.slots[slot], seen.piece) ? undefined : { slot, pick: now.slots[slot]! } }
}

/** Puts the piece that was asked about or offered in the build. */
export function accept(s: Saving): Saving {
  const it = s.asked ?? s.offered
  return it ? { ...s, slots: { ...s.slots, [it.slot]: it.pick }, asked: undefined, offered: undefined } : s
}
