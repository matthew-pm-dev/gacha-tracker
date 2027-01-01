// Artifact sets the player adds because the app doesn't have them yet.
import type { GearSet } from '../games/gear/types'
import { letters, matchPiece, matchSet } from './gear'

/** Looks for the placeholder pictures. Their colors and patterns are in index.css (`.set-icon.custom`). */
export const SET_STYLES = ['ember', 'tide', 'grove', 'storm', 'frost', 'dusk'] as const
export type SetStyle = (typeof SET_STYLES)[number]

/** `pieces` can be incomplete: they're often added one by one, as they're found. */
export interface CustomSet extends GearSet {
  id: string
  style: SetStyle
  /** Only on the player's beta account (calc/beta.ts). */
  beta?: boolean
}

/** A piece the reader couldn't find in the list: its name as read, its slot, and its set's name if that could be read. `sure`: both names were read the same twice. */
export interface UnknownPiece {
  slot: string
  name: string
  set?: string
  sure?: boolean
}

const MIN_LETTERS = 4
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()

/** A name as read off the game, without what isn't part of it at the ends. Null when that isn't much of a name. */
export function readName(text: string): string | null {
  const name = tidy(text).replace(/^[^\p{L}"“]+|[^\p{L}"”!?]+$/gu, '')
  return letters(name).length >= MIN_LETTERS ? name : null
}

/** The set's name from the lines under the substats: "Name of the Set:(4)", and then what the set does. */
export function readSetName(lines: string[]): string | null {
  const name = /^(.*?)\s*(?:[:;]|\(\d\))/.exec(tidy(lines.join(' ')))?.[1]
  return name ? readName(name) : null
}

/** Without spaces at the ends and empty pieces. */
export const tidySet = (s: CustomSet): CustomSet => ({
  ...s,
  name: tidy(s.name),
  pieces: Object.fromEntries(Object.entries(s.pieces).flatMap(([slot, name]) => (tidy(name) ? [[slot, tidy(name)]] : []))),
})

/** Where all pieces of a set just have its name (`numbered` in the settings), that's all there is to know: one for every slot. */
export const withOneName = (set: CustomSet, slots: string[]): CustomSet => ({ ...set, pieces: Object.fromEntries(slots.map((slot) => [slot, set.name])) })

/** The same name but for spaces, signs and capitals. */
export const sameName = (a: string, b: string) => !!letters(a) && letters(a) === letters(b)

/** Sets that have a piece for each of these slots. For the player's own, it may just not be known yet. */
export const setsWith = (sets: GearSet[], slots: string[]) => sets.filter((s) => s.style || slots.every((slot) => s.pieces[slot]))

/** The set another one probably is by now: with nearly the same name, or with half of its pieces' names. */
export function suggestSet(sets: GearSet[], { name, pieces = {} }: { name: string; pieces?: Record<string, string> }): GearSet | undefined {
  const names = Object.entries(pieces)
  return matchSet(sets, name) ?? sets.find((s) => names.length && names.filter(([slot, n]) => sameName(s.pieces[slot] ?? '', n)).length >= names.length / 2)
}

/** A set the game's list has by now: which of the player's sets it probably is, and all names its artifacts are saved under, also of sets they deleted. */
export interface Released {
  to: GearSet
  own: CustomSet[]
  from: string[]
}

/** The sets that are out by now. `names`: the sets of all saved artifacts. Those that have the real set's name already need nothing. */
export function releasedSets(real: GearSet[], mine: CustomSet[], names: string[]): Released[] {
  const found = new Map<GearSet, Released>()
  const add = (name: string, to?: GearSet, own?: CustomSet) => {
    if (!to) return
    const r = found.get(to) ?? { to, own: [], from: [] }
    found.set(to, { to, own: own ? [...r.own, own] : r.own, from: [...r.from, name] })
  }
  for (const s of mine) add(s.name, suggestSet(real, s), s)
  for (const name of new Set(names)) if (![...real, ...mine].some((s) => s.name === name)) add(name, suggestSet(real, { name }))
  return [...found.values()]
}

/** To pick a set from: the player's own, then the game's with the newest first, and the less rare ones last. One without a day is too new for the updater to have it. */
export const newestSets = (sets: GearSet[]) =>
  [...sets.filter((s) => s.style).reverse(), ...sets.filter((s) => !s.style).sort((a, b) => (b.stars ?? 5) - (a.stars ?? 5) || (b.released ?? '9').localeCompare(a.released ?? '9') || a.name.localeCompare(b.name, 'en'))]

const same = (a: string, b: string) => tidy(a).toLowerCase() === tidy(b).toLowerCase()

/**
 * What keeps a set from being saved, and what may be a mistake. The reader goes by the pieces' names, so each has to be
 * different from all others. `others`: every other set, the game's and the player's. `oneName`: it goes by the set's name alone.
 */
export function checkSet(set: CustomSet, others: GearSet[], oneName = false): { error?: string; notes: string[] } {
  const { name, pieces } = tidySet(set)
  const names = Object.values(pieces)
  if (!name) return { error: 'Give the set a name.', notes: [] }
  if (others.some((o) => same(o.name, name))) return { error: `There's already a set called “${name}”.`, notes: [] }
  if (oneName) {
    if (letters(name).length < MIN_LETTERS) return { error: `“${name}” is too short to be recognized.`, notes: [] }
    const close = matchSet(others, name)
    if (close && sameName(close.name, name)) return { error: `There's already a set called “${close.name}”.`, notes: [] }
    return { notes: close ? [`“${name}” is close to “${close.name}”. Check that it isn't the same one.`] : [] }
  }
  if (!names.length) return { error: 'Add the name of at least one piece.', notes: [] }
  const short = names.find((n) => letters(n).length < MIN_LETTERS)
  if (short) return { error: `“${short}” is too short to be recognized.`, notes: [] }
  const twice = names.find((n, i) => names.findIndex((m) => letters(m) === letters(n)) !== i)
  if (twice) return { error: `Two pieces are called “${twice}”.`, notes: [] }
  const notes: string[] = []
  for (const n of names) {
    const close = matchPiece(others, n)
    if (!close) continue
    if (letters(close.name) === letters(n)) return { error: `“${n}” is already in ${close.set}.`, notes: [] }
    notes.push(`“${n}” is close to “${close.name}” from ${close.set}. Check that it isn't the same one.`)
  }
  return { notes }
}

/** The set a found piece makes: the one of the player's with this name, with the piece added, or else a new one. Without a `style`, that one's or the next. */
export function withFound(mine: CustomSet[], found: UnknownPiece, { id, name, style }: { id: string; name: string; style?: SetStyle }): CustomSet {
  const set = mine.find((s) => sameName(s.name, name)) ?? { id, name, pieces: {}, style: SET_STYLES[mine.length % SET_STYLES.length] }
  return { ...set, style: style ?? set.style, pieces: { ...set.pieces, [found.slot]: found.name } }
}

/** The list with a set changed, or added at the end. */
export const putSet = (all: CustomSet[], set: CustomSet) => (all.some((s) => s.id === set.id) ? all.map((s) => (s.id === set.id ? set : s)) : [...all, set])

/** Adds the sets of a file. One that's there already only gets the pieces it doesn't have. */
export function addSets(all: CustomSet[], more: CustomSet[]): CustomSet[] {
  return more.reduce((list, set) => {
    const mine = list.find((s) => same(s.name, set.name))
    if (mine) return putSet(list, { ...mine, pieces: { ...set.pieces, ...mine.pieces } })
    return [...list, list.some((s) => s.id === set.id) ? { ...set, id: `${set.id}-${list.length}` } : set]
  }, all)
}

const isCustom = (s: GearSet): s is CustomSet => !!s.style

/**
 * What to do with a found piece, going by its set's name. `known`: the app has that set, so the piece's name was only read
 * wrong. `fill`: one of the player's sets doesn't have this piece yet, and nothing speaks against adding it. `ask`: the
 * player decides; `likely` is the set it probably belongs to, if there is one.
 */
export function placeFor(sets: GearSet[], found: UnknownPiece): { kind: 'known' } | { kind: 'fill'; set: CustomSet } | { kind: 'ask'; likely?: CustomSet } {
  const set = found.set ? matchSet(sets, found.set) : null
  // Without its set's name: the newest one that doesn't have that slot yet.
  if (!found.set) return { kind: 'ask', likely: sets.filter(isCustom).findLast((s) => !s.pieces[found.slot]) }
  if (!set) return { kind: 'ask' }
  if (!isCustom(set)) return set.pieces[found.slot] ? { kind: 'known' } : { kind: 'ask' }
  const { error, notes } = checkSet({ ...set, pieces: { ...set.pieces, [found.slot]: found.name } }, sets.filter((s) => s !== set))
  return found.sure && !set.pieces[found.slot] && !error && !notes.length ? { kind: 'fill', set } : { kind: 'ask', likely: set }
}
