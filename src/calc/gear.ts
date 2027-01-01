// Turning what was read off a piece of gear into stats, and comparing pieces. No pictures here.
import type { GearConfig, GearSet } from '../games/gear/types'

export interface Substat {
  id: string
  /** As shown in the game: 7.4 for "7.4%". */
  value: number
}

type SubstatRule = GearConfig['substats'][number]

const sums = new WeakMap<number[], Map<number, Set<number>>>()

/** Every value some rolls can add up to, in hundredths, with how many rolls that can be. */
function rollSums(rolls: number[], most: number): Map<number, Set<number>> {
  const known = sums.get(rolls)
  if (known) return known
  const all = new Map<number, Set<number>>()
  let now = new Set([0])
  for (let n = 1; n <= most; n++) {
    now = new Set([...now].flatMap((sum) => rolls.map((r) => sum + Math.round(r * 100))))
    for (const s of now) all.set(s, (all.get(s) ?? new Set()).add(n))
  }
  sums.set(rolls, all)
  return all
}

/** How many rolls can give the value shown. Empty when the game can't show it. */
export function rollCounts(cfg: GearConfig, stat: SubstatRule, rarity: number, value: number): number[] {
  const rolls = stat.rolls[rarity]
  if (!rolls) return []
  const most = cfg.totalRolls[rarity][1] - cfg.substatCount + 1
  const room = stat.percent ? 5.1 : 51 // rounded to a tenth of a percent, or a whole number
  const counts = new Set<number>()
  for (const [sum, n] of rollSums(rolls, most)) if (Math.abs(sum - value * 100) <= room) for (const c of n) counts.add(c)
  return [...counts]
}

/**
 * Whether these can be the substats of one maxed piece: all different, not its main stat, and with the right number
 * of rolls together. Catches a wrong digit that happens to be another value the game can show.
 */
export function fitsTogether(cfg: GearConfig, substats: Substat[], rarity: number, main?: string): boolean {
  if (new Set(substats.map((s) => s.id)).size < substats.length || substats.some((s) => s.id === main)) return false
  let totals = new Set([0])
  for (const s of substats) {
    const counts = rollCounts(cfg, cfg.substats.find((x) => x.id === s.id)!, rarity, s.value)
    totals = new Set([...totals].flatMap((t) => counts.map((c) => t + c)))
  }
  const [least, most] = cfg.totalRolls[rarity]
  return [...totals].some((t) => t >= least && t <= most)
}

const spreads = new WeakMap<number[], Map<number, number>[]>()

/** For every number of rolls: each sum they can give, in hundredths, with how likely it is. */
function rollSpread(rolls: number[], most: number): Map<number, number>[] {
  const known = spreads.get(rolls)
  if (known) return known
  const all = [new Map([[0, 1]])]
  for (let n = 1; n <= most; n++) {
    const next = new Map<number, number>()
    for (const [sum, p] of all[n - 1]) for (const r of rolls) next.set(sum + Math.round(r * 100), (next.get(sum + Math.round(r * 100)) ?? 0) + p / rolls.length)
    all.push(next)
  }
  spreads.set(rolls, all)
  return all
}

/**
 * How many rolls went into each substat of a maxed piece, the first one included. Some values can come from two numbers
 * of rolls (four high ones or five low ones). Then it's the likeliest split that adds up to what a piece can have.
 */
export function rollSplit(cfg: GearConfig, substats: Substat[], rarity: number): number[] | null {
  const total = cfg.totalRolls[rarity]
  if (!total) return null
  const [least, most] = total
  const options = substats.map((s) => {
    const stat = cfg.substats.find((x) => x.id === s.id)
    if (!stat?.rolls[rarity]) return []
    const room = stat.percent ? 5.1 : 51
    return rollSpread(stat.rolls[rarity], most - cfg.substatCount + 1).flatMap((sums, n) => {
      let p = 0
      for (const [sum, chance] of sums) if (Math.abs(sum - s.value * 100) <= room) p += chance
      // Rolls after the first land on any substat, so many on the same one are rarer.
      for (let k = 2; k < n; k++) p /= k
      return n && p ? [{ n, p }] : []
    })
  })
  let best: { split: number[]; p: number } | null = null
  const go = (i: number, split: number[], sum: number, p: number) => {
    if (i === options.length) {
      if (sum >= least && sum <= most && (!best || p > best.p)) best = { split, p }
      return
    }
    for (const o of options[i]) if (sum + o.n <= most) go(i + 1, [...split, o.n], sum + o.n, p * o.p)
  }
  go(0, [], 0, 1)
  return (best as { split: number[] } | null)?.split ?? null
}

export interface SubstatTotal extends Substat {
  /** Missing when one of the pieces has values that don't add up. */
  rolls?: number
}

/** What some substats add up to over all pieces, with their rolls. In the settings' order for it (`totalsOrder`), without the ones no piece has. */
export function substatTotals(cfg: GearConfig, pieces: { stars: number; substats: Substat[] }[], ids: string[]): SubstatTotal[] {
  const totals = new Map<string, { tenths: number; rolls?: number }>()
  for (const p of pieces) {
    const split = rollSplit(cfg, p.substats, p.stars)
    p.substats.forEach((s, i) => {
      const sum = totals.get(s.id) ?? { tenths: 0, rolls: 0 }
      totals.set(s.id, { tenths: sum.tenths + Math.round(s.value * 10), rolls: split && sum.rolls !== undefined ? sum.rolls + split[i] : undefined })
    })
  }
  const order = new Set([...cfg.totalsOrder, ...cfg.substats.map((s) => s.id)])
  return [...order].flatMap((id) => {
    const t = ids.includes(id) && totals.get(id)
    return t ? [{ id, value: t.tenths / 10, rolls: t.rolls }] : []
  })
}

/** All their rolls together: what players mean by a "34 substat" build. Null when some aren't known. */
export const totalRolls = (totals: SubstatTotal[]) => totals.reduce<number | null>((sum, t) => (sum === null || t.rolls === undefined ? null : sum + t.rolls), 0)

function distance(a: string, b: string): number {
  let row = [...b].map((_, i) => i + 1)
  for (let i = 0; i < a.length; i++) {
    let before = i
    let left = i + 1
    row = row.map((up, j) => {
      const now = Math.min(up + 1, left + 1, before + (a[i] === b[j] ? 0 : 1))
      before = up
      left = now
      return now
    })
  }
  return row.at(-1) ?? a.length
}

/** What names are compared by. */
export const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')

/** The substat with this name, if it can have that value. Null unless it's something the game can show. */
export function findSubstat(cfg: GearConfig, label: string, value: number, percent: boolean, rarity: number): Substat | null {
  const name = letters(label)
  // Short names have to be exact; long ones can have a wrong letter or two.
  const stat = cfg.substats.find((s) => s.percent === percent && distance(name, letters(s.label)) <= Math.floor(s.label.length / 7))
  return stat && rollCounts(cfg, stat, rarity, value).length ? { id: stat.id, value } : null
}

/** A line per substat; null where it couldn't be read. */
export type Lines = (Substat | null)[]

const sameStat = (a: Substat, b: Substat) => a.id === b.id && Math.abs(a.value - b.value) < 0.05

/** How the lines read compare with a piece's. The game always lists a piece's substats in the same order. */
export function compareLines(read: Lines, piece: Lines) {
  let same = 0
  const odd: number[] = [] // the lines that differ
  piece.forEach((p, i) => {
    const r = read[i]
    if (!r || !p) return
    if (sameStat(r, p)) same++
    else odd.push(i)
  })
  return { same, different: odd.length, odd }
}

/**
 * Whether a piece is the one looked for. `unsure`: look again before saying anything. One odd line may be
 * something drifting over it, but two at once hardly ever are, so most misses are certain straight away.
 */
export function verdict(read: Lines, wanted: Substat[]): 'match' | 'miss' | 'unsure' {
  const { same, different } = compareLines(read, wanted)
  if (same === wanted.length) return 'match'
  return different >= 2 ? 'miss' : 'unsure'
}

/** The same name, give or take a letter or two read wrong. */
export const similarNames = (a: string, b: string) => distance(letters(a), letters(b)) <= Math.min(2, Math.floor(Math.min(a.length, b.length) / 3))

/** What the button says: whether the character on screen wears the piece, or has nothing in that slot. Null when it can't be read. */
export function matchButton(cfg: GearConfig, text: string): 'own' | 'other' | 'empty' | null {
  const read = letters(text)
  return (['own', 'other', 'empty'] as const).find((k) => distance(read, letters(cfg.wearButton[k])) <= 1) ?? null
}

/** Which slot the line under the name says. */
export function matchSlot(cfg: GearConfig, text: string): string | null {
  const read = letters(text)
  return cfg.slots.find((s) => distance(read, letters(s.label)) <= 3)?.id ?? null
}

/** Which piece a name is, going by the list. Null when nothing is close enough. */
export function matchPiece(sets: GearSet[], text: string): { set: string; slot: string; name: string } | null {
  const read = letters(text)
  let best: { set: string; slot: string; name: string; off: number } | null = null
  for (const set of sets)
    for (const [slot, name] of Object.entries(set.pieces)) {
      const off = distance(read, letters(name))
      if (!best || off < best.off) best = { set: set.name, slot, name, off }
    }
  return best && best.off <= letters(best.name).length * 0.25 ? { set: best.set, slot: best.slot, name: best.name } : null
}

/** Which set a name is, going by the list. Null when nothing is close enough. */
export function matchSet<T extends GearSet>(sets: T[], text: string): T | null {
  const read = letters(text)
  const [best] = sets.map((set) => ({ set, off: distance(read, letters(set.name)) })).sort((a, b) => a.off - b.off)
  return best && best.off <= letters(best.set.name).length * 0.15 ? best.set : null
}

/**
 * The main stat of a maxed piece. Its value follows from the stat, so what was read there only has to agree.
 * Null when the name can't be read, or the value read belongs to another stat.
 */
export function matchMain(cfg: GearConfig, label: string, value: string, slot: string, rarity: number): string | null {
  const read = letters(label)
  const can = cfg.slots.find((s) => s.id === slot)?.mains ?? []
  // The closest one: Hydro is near enough to Pyro, and Ice to Fire, to pass for it.
  const [best, second] = cfg.mains
    .filter((m) => can.includes(m.id))
    .map((m) => ({ main: m, off: distance(read, letters(m.label)) }))
    .sort((a, b) => a.off - b.off)
  if (!best || best.off > Math.floor(best.main.label.length / 7) || (second?.off === best.off && second.main.label !== best.main.label)) return null
  // A slot with only one main stat needs no more proof.
  const digits = (s: string) => s.replace(/\D/g, '')
  return can.length === 1 || digits(value) === digits(String(best.main.max[rarity])) ? best.main.id : null
}
