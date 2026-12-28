// Which of a row of choices are shown together (the Pull tracker's banner types).
// Kept as a list of ids; an empty list means all of them.

/** The ids shown, in the row's order. Unknown ones are left out. */
export function shownIds<T extends string>(all: readonly T[], picked: readonly string[]): T[] {
  const list = all.filter((id) => picked.includes(id))
  return list.length ? list : [...all]
}

/**
 * The new list after a click on `id`: only that one, or with `add` that one switched on or off
 * next to the others. All is the state with none picked: from there a click picks just that one, and
 * switching the last one off goes back to it, so two clicks on the same one never lead somewhere else.
 */
export function pickShown<T extends string>(all: readonly T[], picked: readonly string[], id: T, add: boolean): T[] {
  if (!add) return [id]
  const shown = shownIds(all, picked)
  const lit = shown.length === all.length ? [] : shown
  const next = all.filter((x) => (x === id ? !lit.includes(x) : lit.includes(x)))
  return next.length === all.length ? [] : next
}

/** What's picked on the page, and whether multi-select is on. */
export interface Picked {
  ids: string[]
  several: boolean
}

/** How long a selection is kept after leaving the page. */
export const KEEP_MINUTES = 30

/** What to keep when leaving the page at `now` (milliseconds). */
export const keepPicked = (picked: Picked, now: number): string => JSON.stringify({ ...picked, at: now })

/** The selection to open the page with: the kept one if it's recent enough, or else all with multi-select off. */
export function openingPick(kept: string | null, now: number): Picked {
  const fresh: Picked = { ids: [], several: false }
  try {
    const k = JSON.parse(kept ?? 'null') as (Picked & { at: number }) | null
    if (!k || !Array.isArray(k.ids) || !(now - k.at <= KEEP_MINUTES * 60_000)) return fresh
    return { ids: k.ids, several: k.several === true }
  } catch {
    return fresh
  }
}
