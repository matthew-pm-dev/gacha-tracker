// Artifact sets the player adds because the app doesn't have them yet.
import type { GearSet } from '../games/gear/types'
import { letters, matchPiece } from './gear'

/** Looks for the placeholder pictures. Their colors and patterns are in index.css (`.set-icon.custom`). */
export const SET_STYLES = ['ember', 'tide', 'grove', 'storm', 'frost', 'dusk'] as const
export type SetStyle = (typeof SET_STYLES)[number]

/** `pieces` can be incomplete: they're often added one by one, as they're found. */
export interface CustomSet extends GearSet {
  id: string
  style: SetStyle
}

/** A piece the reader couldn't find in the list: its name as read, and its slot. */
export interface UnknownPiece {
  slot: string
  name: string
}

const MIN_LETTERS = 4
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()

/** A name as read off the game, without what isn't part of it at the ends. Null when that isn't much of a name. */
export function readName(text: string): string | null {
  const name = tidy(text).replace(/^[^\p{L}"“]+|[^\p{L}"”!?]+$/gu, '')
  return letters(name).length >= MIN_LETTERS ? name : null
}

/** Without spaces at the ends and empty pieces. */
export const tidySet = (s: CustomSet): CustomSet => ({
  ...s,
  name: tidy(s.name),
  pieces: Object.fromEntries(Object.entries(s.pieces).flatMap(([slot, name]) => (tidy(name) ? [[slot, tidy(name)]] : []))),
})

const same = (a: string, b: string) => tidy(a).toLowerCase() === tidy(b).toLowerCase()

/**
 * What keeps a set from being saved, and what may be a mistake. The reader goes by the pieces' names, so each has to be
 * different from all others. `others`: every other set, the game's and the player's.
 */
export function checkSet(set: CustomSet, others: GearSet[]): { error?: string; notes: string[] } {
  const { name, pieces } = tidySet(set)
  const names = Object.values(pieces)
  if (!name) return { error: 'Give the set a name.', notes: [] }
  if (others.some((o) => same(o.name, name))) return { error: `There's already a set called “${name}”.`, notes: [] }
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

/** Where a found piece most likely goes: the newest set that doesn't have that slot yet. */
export const likelySet = (all: CustomSet[], found: UnknownPiece) => all.findLast((s) => !s.pieces[found.slot])
