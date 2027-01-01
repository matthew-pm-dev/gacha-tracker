// Saved builds: which pieces a character wears for a team. Pieces are kept once and shared between builds.
import type { GearPiece, Loadout } from '../db/types'
import type { Adaptive, GearCharacter, GearConfig } from '../games/gear/types'
import { similarNames } from './gear'

/** What a piece is, without where it's kept. */
export type PieceFacts = Omit<GearPiece, 'id' | 'gameId' | 'createdAt'>

export const factsOf = ({ slot, set, main, stars, substats }: PieceFacts): PieceFacts => ({ slot, set, main, stars, substats })

/** Two pieces with the same of everything are taken for the same one. A rerolled piece is another piece. */
export const pieceKey = (p: PieceFacts) => [p.slot, p.set, p.main, p.stars, ...p.substats.map((s) => `${s.id}=${s.value}`)].join('|')

/** The sets of a build with how many pieces, most first. */
export function setCounts(pieces: Pick<GearPiece, 'set'>[]): [set: string, count: number][] {
  const counts = new Map<string, number>()
  for (const p of pieces) counts.set(p.set, (counts.get(p.set) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}

export interface FilterPlan {
  /** Sets with two pieces or more, with their slots: filter for these first, all at once. */
  sets: { set: string; slots: string[] }[]
  /** Single pieces of other sets, which come last. */
  off: { set: string; slot: string }[]
  /** No filter needed: the game lists these sets first by itself. Then single pieces of them are in `sets` too. */
  listedFirst: boolean
}

/** What to filter for in the game to find a build's pieces. Changing the filter takes longer than a few more pieces in the list. `first`: the sets the game lists first for this character. */
export function filterPlan(cfg: GearConfig, pieces: Pick<GearPiece, 'set' | 'slot'>[], first: string[] = []): FilterPlan {
  const at = (slot: string) => cfg.slots.findIndex((s) => s.id === slot)
  const slotsOf = (set: string) => pieces.filter((p) => p.set === set).map((p) => p.slot).sort((a, b) => at(a) - at(b))
  const all = setCounts(pieces).map(([set]) => ({ set, slots: slotsOf(set) }))
  const several = all.filter((s) => s.slots.length > 1)
  const listedFirst = several.length > 0 && several.every((s) => first.includes(s.set))
  const main = (s: (typeof all)[number]) => s.slots.length > 1 || (listedFirst && first.includes(s.set))
  return {
    listedFirst,
    sets: all.filter(main).sort((a, b) => b.slots.length - a.slots.length || at(a.slots[0]) - at(b.slots[0])),
    off: all.filter((s) => !main(s)).map((s) => ({ set: s.set, slot: s.slots[0] })).sort((a, b) => at(a.slot) - at(b.slot)),
  }
}

/** The slots in the order to go through them: first what the filter is set for, then the single pieces. */
export function equipOrder(cfg: GearConfig, pieces: Pick<GearPiece, 'set' | 'slot'>[], first?: string[]): string[] {
  const { sets, off } = filterPlan(cfg, pieces, first)
  const main = new Set(sets.flatMap((s) => s.slots))
  return [...cfg.slots.map((s) => s.id).filter((s) => main.has(s)), ...off.map((o) => o.slot)]
}

/**
 * The slots worth going to next, in any order: players start with whichever is in front in the game. Only the single
 * pieces wait for the rest, because the filter has to change for them.
 */
export function slotsLeft(cfg: GearConfig, pieces: Pick<GearPiece, 'set' | 'slot'>[], done: (slot: string) => boolean, first?: string[]): string[] {
  const { off } = filterPlan(cfg, pieces, first)
  const left = equipOrder(cfg, pieces, first).filter((s) => !done(s))
  const filtered = left.filter((s) => !off.some((o) => o.slot === s))
  return filtered.length ? filtered : left
}

/** A character's builds as the player ordered them; ones added since come last. Beta builds come first in beta mode, and last without it. */
export const sortBuilds = (builds: Loadout[], betaMode = false) =>
  [...builds].sort((a, b) => (Number(!!b.beta) - Number(!!a.beta)) * (betaMode ? 1 : -1) || (a.order ?? Infinity) - (b.order ?? Infinity) || a.createdAt.localeCompare(b.createdAt))

/** Which element a build is for, for characters who can change theirs. Those saved before the app asked count as the oldest one, which everyone has: the list is newest first. */
export const elementOf = (l: Pick<Loadout, 'element'>, adaptive?: Adaptive) => l.element ?? adaptive?.elements.at(-1)

/** Whose build it is: "Traveler (Pyro)" for characters who can change their element. */
export const ownerOf = (l: Pick<Loadout, 'character' | 'element'>) => (l.element ? `${l.character} (${l.element})` : l.character)

/** Whose builds have an artifact, by name, and what those builds are called. */
export function ownersOf(builds: Loadout[], id: string): { owner: string; builds: string[] }[] {
  const by = new Map<string, string[]>()
  for (const l of builds) if (Object.values(l.pieces).includes(id)) by.set(ownerOf(l), [...(by.get(ownerOf(l)) ?? []), l.name])
  return [...by].map(([owner, names]) => ({ owner, builds: names })).sort((a, b) => a.owner.localeCompare(b.owner, 'en'))
}

/** The name to suggest for a duplicate: "Main (1)", or the next number that's free. */
export function copyName(name: string, taken: string[]): string {
  const base = name.replace(/ \(\d+\)$/, '')
  for (let n = 1; ; n++) if (!taken.includes(`${base} (${n})`)) return `${base} (${n})`
}

/** The character a build is for. Names read off the screen can have a wrong letter, and some characters were announced with a longer name than they have in the game. */
export function characterFor(list: GearCharacter[], name: string): GearCharacter | undefined {
  const same = list.find((c) => c.name === name || c.full === name)
  if (same) return same
  const close = list.filter((c) => similarNames(c.name, name))
  if (close.length) return close.length === 1 ? close[0] : undefined
  const words = (s: string) => ` ${s} `
  const part = list.filter((c) => c.name.length > 3 && name.length > 3 && (words(name).includes(words(c.name)) || words(c.name).includes(words(name))))
  return part.length === 1 ? part[0] : undefined
}

export interface CharacterFilter {
  text: string
  /** Any of these, like the game's own filter. None: all. */
  elements?: string[]
  weapons?: string[]
}

/**
 * Any part of the name, without accents or capitals. Characters who can change their element come with any of theirs,
 * and as that one: the newest, if several are picked.
 */
export function filterCharacters<T extends Pick<GearCharacter, 'name'> & Partial<GearCharacter> & { adaptive?: Adaptive }>(all: T[], f: CharacterFilter): T[] {
  const wanted = f.elements ?? []
  const list = wanted.length ? all.map((c) => (c.adaptive ? { ...c, element: c.adaptive.elements.find((e) => wanted.includes(e)) } : c)) : all
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase()
  const text = plain(f.text.trim())
  const any = (wanted: string[] | undefined, is: string | undefined) => !wanted?.length || (!!is && wanted.includes(is))
  return list.filter((c) => [c.name, c.short ?? '', c.full ?? ''].some((n) => plain(n).includes(text)) && any(f.elements, c.element) && any(f.weapons, c.weapon))
}

/** Everyone the player can choose from: characters who aren't out only when they want to see them. */
export const offered = <T extends { upcoming?: boolean }>(all: T[], showUpcoming: boolean) => (showUpcoming ? all : all.filter((c) => !c.upcoming))

/** What someone is called where there's little room, and what they're sorted by: "Rina" for Alexandrina Sebastiane. Their own page has the whole name. */
export const shownName = (c: Pick<GearCharacter, 'name' | 'short'>, { fullNames }: Pick<GearConfig, 'fullNames'>) => (c.short && !fullNames?.includes(c.name) ? c.short : c.name)

export type RosterSort = 'new' | 'name' | 'element' | 'recent'

/** Favorites first. `new`: by when they came out or were last improved, since those are the ones played most.
 * A buff counts from the first day of its patch, so on the same day the new character goes first. Who isn't out yet is newer than everyone. Who can change their element is as new as the one shown. `last`: when their builds changed. */
export function sortRoster<T extends Pick<GearCharacter, 'name'> & Partial<GearCharacter> & { pinned?: boolean; last?: string; adaptive?: Adaptive }>(list: T[], by: RosterSort, { elements, buffs, fullNames }: Pick<GearConfig, 'elements' | 'buffs' | 'fullNames'>): T[] {
  const released = (c: T) => c.adaptive?.released[c.element ?? ''] ?? c.released
  const since = (c: T) => c.upcoming ? '9999' : [released(c), c.buffed, buffs[c.name]].reduce<string>((a, b) => (b && b > a ? b : a), '')
  const isNew = (c: T) => Number(!!released(c) && released(c) === since(c))
  const element = (c: T) => (c.element ? elements.indexOf(c.element) : elements.length)
  const order = (a: T, b: T) => (by === 'new' ? since(b).localeCompare(since(a)) || isNew(b) - isNew(a) : by === 'element' ? element(a) - element(b) : by === 'recent' ? (b.last ?? '').localeCompare(a.last ?? '') : 0)
  return [...list].sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || order(a, b) || shownName(a, { fullNames }).localeCompare(shownName(b, { fullNames })))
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
