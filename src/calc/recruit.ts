import type { RecruitConfig } from '../games/recruit/types'

// Recruitment helper: turning what was read on screen into tags, and tags into guaranteed combos.
// How it works: docs/UTILITIES.md.

const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')

/** How many letters to add, drop or change to turn one word into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

/**
 * The tag that was read, allowing one wrong letter, or null when it isn't clearly one tag. Strict on
 * purpose: half of "Senior Operator" must not become "Top Operator", nor half of "DP-Recovery" "DPS".
 */
export function matchTag(text: string, tags: string[]): string | null {
  const read = letters(text)
  const exact = tags.find((t) => letters(t) === read)
  if (exact) return exact
  const close = tags.filter((t) => distance(read, letters(t)) === 1 && (letters(t).length > 4 || letters(t).length === read.length))
  return close.length === 1 ? close[0] : null
}

export type TagReading =
  | { kind: 'clear'; tags: string[] }
  /** Something is over some of the slots, but the others show it's still the same set. */
  | { kind: 'covered'; tags: string[]; slots: number[] }
  | { kind: 'unclear'; tags: (string | null)[]; slots: number[] }

/** What a new look at the screen says, given the last set that was read in full. */
export function nextReading(tags: (string | null)[], last: string[] | null): TagReading {
  // Part of the word that was there counts as covered too: "Supporter" with its end hidden reads "Support".
  const odd = tags.flatMap((t, i) => (t === null || (last && t !== last[i] && letters(last[i]).includes(letters(t))) ? [i] : []))
  if (last && odd.length && odd.length <= 2 && tags.every((t, i) => odd.includes(i) || t === last[i])) return { kind: 'covered', tags: last, slots: odd }
  const slots = tags.flatMap((t, i) => (t === null ? [i] : []))
  return slots.length ? { kind: 'unclear', tags, slots } : { kind: 'clear', tags: tags as string[] }
}

export interface Recruit {
  name: string
  stars: number
}

/** Lowest rarity first: when a lower one can come, it nearly always does, so that's what a combo is worth. */
const operators = (cfg: RecruitConfig, tags: string[], [min, max]: [number, number]): Recruit[] =>
  cfg.operators
    .filter(([, stars, has]) => stars >= min && stars <= max && tags.every((t) => has.includes(t)))
    .map(([name, stars]) => ({ name, stars }))
    .sort((a, b) => a.stars - b.stars || a.name.localeCompare(b.name))

/** Everyone who can come out of these tags with the usual timer, lowest rarity first. */
export function recruitPool(cfg: RecruitConfig, tags: string[]): Recruit[] {
  const special = cfg.only.find((o) => tags.includes(o.tag))
  const wanted = tags.filter((t) => !cfg.only.some((o) => o.tag === t))
  return operators(cfg, wanted, special ? [special.stars, special.stars] : cfg.timer.stars)
}

export interface Combo {
  tags: string[]
  /** Guaranteed at least this many. */
  stars: number
  pool: Recruit[]
}

/** Every set of tags that can be picked. Tags that don't change who can come are left out: they could only get in the way. */
function combos(cfg: RecruitConfig, tags: string[], poolOf: (set: string[]) => Recruit[]): Combo[] {
  const unique = [...new Set(tags)]
  const all: Combo[] = []
  for (let bits = 1; bits < 1 << unique.length; bits++) {
    const set = unique.filter((_, i) => bits & (1 << i))
    if (set.length > cfg.maxTags) continue
    const pool = poolOf(set)
    if (pool.length) all.push({ tags: set, stars: Math.min(...pool.map((o) => o.stars)), pool })
  }
  const who = (c: Combo) => c.pool.map((o) => o.name).join()
  return all.filter((c) => !all.some((o) => o.tags.length < c.tags.length && o.tags.every((t) => c.tags.includes(t)) && who(o) === who(c)))
}

/** Fewest possible operators first. */
const narrowest = (a: Combo, b: Combo) => a.pool.length - b.pool.length || b.tags.length - a.tags.length

/** Combinations that guarantee `minStars` or better with the usual timer: the highest guarantee first, then the narrowest. */
export function goodCombos(cfg: RecruitConfig, tags: string[], minStars = cfg.goodStars): Combo[] {
  return combos(cfg, tags, (set) => recruitPool(cfg, set))
    .filter((c) => c.stars >= minStars)
    .sort((a, b) => b.stars - a.stars || narrowest(a, b))
}

/** Whether nothing but a robot can come. */
export const onlyRobots = (cfg: RecruitConfig, c: Combo) => c.pool.every((o) => o.stars === cfg.robotStars)

/**
 * Combinations worth trying for a robot, with the robots' timer: only robots can come (listed first),
 * or a robot or someone good.
 */
export function robotCombos(cfg: RecruitConfig, tags: string[]): Combo[] {
  // The special tags only do their job with the usual timer.
  const usable = tags.filter((t) => !cfg.only.some((o) => o.tag === t))
  return combos(cfg, usable, (set) => operators(cfg, set, cfg.robotTimer.stars))
    .filter((c) => c.stars === cfg.robotStars && c.pool.every((o) => o.stars === cfg.robotStars || o.stars >= cfg.goodStars))
    .sort((a, b) => Number(onlyRobots(cfg, b)) - Number(onlyRobots(cfg, a)) || narrowest(a, b))
}

/**
 * The combos the picked tags make, without those that are only part of another one: Top Operator + Sniper
 * counts, Top Operator then doesn't. Three tags can make two pairs, and then both count.
 */
export function bestPicked(list: Combo[], picked: string[]): Combo[] {
  const made = list.filter((c) => c.tags.every((t) => picked.includes(t)))
  return made.filter((c) => !made.some((other) => other.tags.length > c.tags.length && c.tags.every((t) => other.tags.includes(t))))
}

const toMinutes = (label: string) => {
  const [hours, minutes] = label.split(':').map(Number)
  return hours * 60 + minutes
}

/**
 * The timer as read off the screen ("012000", with or without colons), like "1:20". Null unless it's a time the game can
 * show (steps of ten minutes, up to the usual timer), so a misread never passes for one.
 */
export function readTimer(cfg: RecruitConfig, text: string): string | null {
  const digits = text.replace(/\D/g, '').match(/^0(\d)([0-5]0)00$/)
  if (!digits) return null
  const label = `${digits[1]}:${digits[2]}`
  return toMinutes(label) >= 60 && toMinutes(label) <= toMinutes(cfg.timer.label) ? label : null
}

/** `shown`: undefined until it's read, null when it can't be. */
export interface TimerMemory {
  shown?: string | null
  last?: string
  misses: number
}

const MISSES = 4

/**
 * What to show after another reading, so that one odd reading changes nothing: a time counts once it's
 * read twice in a row, and it's unreadable after a few misses in a row.
 */
export function nextTimer({ shown, last, misses }: TimerMemory, read: string | null): TimerMemory {
  if (read === null) return { shown: misses + 1 >= MISSES ? null : shown, last, misses: misses + 1 }
  return { shown: read === last ? read : shown, last: read, misses: 0 }
}

/** `other`: not for these, but right for the other group. */
export type TimerCheck = 'right' | 'wrong' | 'other'

/**
 * Whether the timer on screen fits what's listed. With both kinds listed, either timer can be meant,
 * and the wrong ones are only reported once, with the combos.
 */
export function checkTimer(cfg: RecruitConfig, timer: string, listed: { combos: boolean; robots: boolean }): { combos: TimerCheck; robots: TimerCheck } {
  const usual = timer === cfg.timer.label
  const robot = timer === cfg.robotTimer.label
  return {
    combos: usual ? 'right' : robot && listed.robots ? 'other' : 'wrong',
    robots: robot ? 'right' : listed.combos ? 'other' : 'wrong',
  }
}
