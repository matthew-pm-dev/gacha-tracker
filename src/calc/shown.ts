// Which of a row of choices are shown together (the Pull tracker's banner types).
// Saved as a list of ids; an empty list means all of them, so ones added later are shown too.

/** The ids shown, in the row's order. Saved ones that don't exist anymore are left out. */
export function shownIds<T extends string>(all: readonly T[], saved: readonly string[]): T[] {
  const list = all.filter((id) => saved.includes(id))
  return list.length ? list : [...all]
}

/**
 * What to save after a click on `id`: only that one, or with `add` that one switched on or off
 * next to the others. All is the state with none picked: from there a click picks just that one, and
 * switching the last one off goes back to it, so two clicks on the same one never lead somewhere else.
 */
export function pickShown<T extends string>(all: readonly T[], saved: readonly string[], id: T, add: boolean): T[] {
  if (!add) return [id]
  const shown = shownIds(all, saved)
  const picked = shown.length === all.length ? [] : shown
  const next = all.filter((x) => (x === id ? !picked.includes(x) : picked.includes(x)))
  return next.length === all.length ? [] : next
}
