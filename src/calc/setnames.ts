// Short names for sets, like "Noblesse" for Noblesse Oblige, and the name to suggest for a build. No imports with code: the updater runs this in Node.
import type { GearSet } from '../games/gear/types.ts'

const SMALL_WORD = /^(of|from|in|and|to|for|with)$/i
const POSSESSIVE = /['’]s$/
const withoutArticle = (s: string) => s.replace(/^(a|an|the) /i, '')
const root = (word: string) => word.toLowerCase().replace(POSSESSIVE, '').replace(/s$/, '')
const wordsOf = (s: string) => s.split(/[ -]/).map(root)

/** A single word that could be about anything: very short, or the game uses it in the name of another set or piece too. */
function isVague(short: string, name: string, sets: GearSet[]): boolean {
  if (short.includes(' ')) return false
  return short.length <= 5 || sets.some((s) => s.name !== name && [s.name, ...Object.values(s.pieces)].some((n) => wordsOf(n).includes(root(short))))
}

/**
 * A guess at what players call a set. "Silken Moon's Serenade" is up to the possessive, "Crimson Witch of Flames" up to
 * the small word, the rest the first word. If that's vague ("Heart of …", "Golden …"): what comes after the small word,
 * or two words. `unsure`: worth a look by hand. A name another set has already isn't used; then it's the full one.
 */
export function shortSetName(name: string, sets: GearSet[]): { short: string; unsure: boolean } {
  const words = withoutArticle(name).split(' ')
  const owner = words.findIndex((w) => POSSESSIVE.test(w))
  const small = words.findIndex((w, i) => i > 0 && SMALL_WORD.test(w))
  const taken = (short: string) => sets.some((s) => s.name !== name && s.short?.toLowerCase() === short.toLowerCase())
  let short = words[0]
  if (owner >= 0 && (small < 0 || owner < small)) short = words.slice(0, owner + 1).join(' ').replace(POSSESSIVE, '')
  else {
    if (small > 0) short = words.slice(0, small).join(' ')
    if (words.length > 1 && (isVague(short, name, sets) || taken(short))) short = small > 0 && small < words.length - 1 ? withoutArticle(words.slice(small + 1).join(' ')) : words.slice(0, 2).join(' ')
  }
  return taken(short) ? { short: name, unsure: true } : { short, unsure: words.length > 1 && isVague(short, name, sets) && !POSSESSIVE.test(words[0]) }
}

/** Sets that can give a build its name: ones worth saving, with enough pieces for a bonus. */
const needsShort = (s: GearSet) => (s.stars ?? 5) >= 4 && Object.keys(s.pieces).length >= 2

/** Gives every set its short name. The ones it had before stay, so changes by hand do too. `added`: the new ones. */
export function withShortNames(sets: GearSet[], before: GearSet[]): { sets: GearSet[]; added: { name: string; short: string; unsure: boolean }[] } {
  const had = new Map(before.map((s) => [s.name, s.short]))
  const named = sets.map((s) => ({ ...s, ...(had.get(s.name) && { short: had.get(s.name) }) }))
  const added: { name: string; short: string; unsure: boolean }[] = []
  for (const s of named) {
    if (s.short || !needsShort(s)) continue
    const guess = shortSetName(s.name, named)
    s.short = guess.short
    added.push({ name: s.name, ...guess })
  }
  return { sets: named, added }
}

/**
 * The name to suggest for a new build: its set, or all with a bonus, the newest first (the player's own sets count as newest). Next to another
 * bonus, a set with four comes first and says so: "4pc Moonlight + Woodpecker". Without a set bonus "Main", then "Build 2".
 * Never one of `taken`, the character's other builds: those get a number. Sets the player added have no short name, so it's guessed.
 */
export function suggestBuildName(sets: GearSet[], pieces: { set: string }[], taken: string[]): string {
  const counts = new Map<string, number>()
  for (const { set } of pieces) counts.set(set, (counts.get(set) ?? 0) + 1)
  const released = (s: GearSet) => s.released ?? '9999'
  const name = [...counts]
    .filter(([, count]) => count >= 2)
    .map(([set, count]) => ({ four: count >= 4, set: sets.find((s) => s.name === set) ?? { name: set, pieces: {} } }))
    .sort((a, b) => Number(b.four) - Number(a.four) || released(b.set).localeCompare(released(a.set)) || a.set.name.localeCompare(b.set.name, 'en'))
    .map(({ four, set }, _, all) => (four && all.length > 1 ? '4pc ' : '') + (set.short ?? shortSetName(set.name, sets).short))
    .join(' + ')
  const used = new Set(taken.map((t) => t.trim().toLowerCase()))
  const free = (base: string, from: number) => {
    let n = from
    while (used.has(`${base} ${n}`.toLowerCase())) n++
    return `${base} ${n}`
  }
  if (!name) return taken.length ? free('Build', taken.length + 1) : 'Main'
  return used.has(name.toLowerCase()) ? free(name, 2) : name
}
