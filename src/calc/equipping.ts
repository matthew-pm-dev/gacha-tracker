// Putting on a build, piece after piece: what was found, and whether it was really put on.

export interface Search {
  /** `found`: the right one was clicked, but not seen being put on yet. It counts as done, unless it turns out it wasn't. */
  found: Record<string, 'found' | 'equipped' | 'already on' | undefined>
  /** The slot being searched, as far as known. */
  slot: string | null
  /** The slot of the last piece clicked, also one that's done. */
  open: string | null
  /** Wrong pieces seen in this slot, and the most stats one had in common. */
  checked: number
  alike: number
  /** The slot where the player went past the match without putting it on. */
  passed: string | null
  /** The set of the last piece seen, when it isn't the one to look for. */
  wrongSet: string | null
  /** The slot whose match just went off the screen without being worn. Fine until another slot is opened. */
  left: string | null
  /** Slots the player went on from without putting the match on. */
  missed: string[]
}

export const NEW_SEARCH: Search = { found: {}, slot: null, open: null, checked: 0, alike: 0, passed: null, wrongSet: null, left: null, missed: [] }

/** A match left behind for another slot isn't done after all. */
const giveUp = (w: Search, slot: string): Search => ({ ...w, found: { ...w.found, [slot]: undefined }, left: null, missed: [...w.missed.filter((s) => s !== slot), slot] })

/** A piece of this slot was clicked. */
export function openSlot(w: Search, slot: string | null): Search {
  if (!slot) return w
  const { left } = w
  return { ...(left && left !== slot && w.found[left] === 'found' ? giveUp(w, left) : w), open: slot }
}

/** The right piece was clicked. */
export const foundPiece = (w: Search, slot: string): Search => ({
  ...w, slot, open: slot, found: { ...w.found, [slot]: 'found' }, checked: 0, alike: 0, passed: null, wrongSet: null, left: null, missed: w.missed.filter((s) => s !== slot),
})

/** The right piece is worn. */
export const wornPiece = (w: Search, slot: string, putOn: boolean): Search => ({
  ...w, found: { ...w.found, [slot]: putOn ? 'equipped' : 'already on' }, passed: w.passed === slot ? null : w.passed, left: w.left === slot ? null : w.left, missed: w.missed.filter((s) => s !== slot),
})

/** The right piece went off the screen, and wasn't worn. The next one may have been seen already, or not yet. */
export function leftPiece(w: Search, slot: string): Search {
  if (w.found[slot] !== 'found') return w
  return w.open && w.open !== slot ? giveUp(w, slot) : { ...w, left: slot }
}
