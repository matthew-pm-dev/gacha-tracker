import type { Banner, Pull } from '../db/types'
import type { BannerType, PlanRow, PullConfig } from '../games/types'
import { bannerType, claimLeft, featuredGot, pullsBefore, runEnd, startFor } from './pulls'
import { type BannerChoice, findRun } from './session'
import { standing } from './standing'

// Planning odds: how likely a featured top-rarity unit is within so many pulls, worked out exactly
// (every pity the player could be at, pull by pull) instead of only the worst case.

/** Chance that a pull is a top-rarity one. `pity`: which pull it is since the last one (1 = right after). */
export function topChance(rate: { base: number; step: number }, type: Pick<BannerType, 'hardPity' | 'softPity'>, pity: number): number {
  if (pity >= type.hardPity) return 1
  const raised = Math.max(0, pity - (type.softPity ?? type.hardPity) + 1)
  return Math.min(1, rate.base + rate.step * raised)
}

export interface OddsStart {
  /** Pulls since the last top-rarity one. */
  pity: number
  /** Chance that a top-rarity pull is a unit that counts. */
  share: number
  /** The same for a featured unit that doesn't count and the player hasn't got yet (the other one, when only a specific one counts). */
  otherShare?: number
  /** Featured units already got on the banner: which `focus` is next. */
  got?: number
  /** Pulls left until the next top-rarity pull is a featured one the player hasn't got, by how many they have (BannerType.focus). */
  focus?: number[]
  /** The unit is certain by this many pulls, whatever happens. */
  sureBy?: number | null
}

/** Stops here when nothing ever makes it certain (the chance is well past 99.9% by then). */
const MOST = 600

/** Chance to have the unit after 0, 1, 2… pulls. Ends where it's certain: exactly 1 only when the rules leave no other way. */
export function oddsByPull(rate: { base: number; step: number }, type: Pick<BannerType, 'hardPity' | 'softPity'>, start: OddsStart): number[] {
  const { share, otherShare = 0, focus = [], sureBy } = start
  const out = [0]
  let done = 0
  // Chance of being at each pity without the unit yet: first with the featured units got at the start, then with the other one too.
  const at = (): number[] => new Array<number>(type.hardPity).fill(0)
  let now = [at(), at()]
  now[0][Math.min(start.pity, type.hardPity - 1)] = 1
  for (let n = 1; n <= MOST; n++) {
    if (sureBy != null && n >= sureBy) {
      out.push(1)
      break
    }
    const next = [at(), at()]
    for (const more of [0, 1]) {
      const got = (start.got ?? 0) + more
      const focused = focus[got] != null && n > focus[got]
      // The first focus gives any featured one; the next gives the one that's missing.
      const sum = share + otherShare
      const hit = !focused ? share : got > 0 ? 1 : share / sum
      const other = !focused ? otherShare : got > 0 ? 0 : otherShare / sum
      now[more].forEach((p, pity) => {
        if (!p) return
        const top = topChance(rate, type, pity + 1)
        done += p * top * hit
        next[1][0] += p * top * other
        next[more][0] += p * top * Math.max(0, 1 - hit - other)
        if (top < 1) next[more][pity + 1] += p * (1 - top)
      })
    }
    now = next
    if (now.every((list) => list.every((p) => p === 0))) {
      out.push(1)
      break
    }
    out.push(Math.min(done, 1 - 1e-12))
  }
  return out
}

/** Chance to have the unit with this many pulls. */
export const chanceWith = (odds: number[], pulls: number): number => odds[Math.min(Math.max(0, pulls), odds.length - 1)]

/** Fewest pulls that give at least this chance; null when even the most pulls looked at don't. */
export function pullsForChance(odds: number[], chance: number): number | null {
  const n = odds.findIndex((p) => p >= chance)
  return n < 0 ? null : n
}

/** "86%", "99.5%", "certain". Never rounds up to 100%. */
export function chanceText(p: number): string {
  if (p >= 1) return 'certain'
  if (p >= 0.99) return `${Math.floor(p * 1000) / 10}%`
  return p > 0 && p < 0.01 ? '<1%' : `${Math.round(p * 100)}%`
}

/** What the unit is certain by, for the table's last column. `pulls`: how many are left; `of`: the fixed number it's part of. */
export type Limit =
  /** A top-rarity pull after this many is the unit. */
  | { kind: 'next'; pulls: number; of: number }
  /** The unit itself within this many pulls, counted by the pity or on the banner. */
  | { kind: 'by'; pulls: number; of: number; pity?: boolean }

export interface PlanOdds {
  key: string
  row: PlanRow
  type: BannerType
  /** Banners running now that this line is about. */
  banners: BannerChoice[]
  /** The player's run, when they've started on the banner. */
  run: Banner | null
  pity: number
  /** Pulls on the banner so far. */
  done: number
  /** Featured units got on the banner so far. */
  got: number
  odds: number[]
  limit: Limit | null
}

/**
 * The lines of the planning table: one per PlanRow, for the banners running now or else the next one
 * of its kind. A banner the player has started on gets a line of its own, since what they've pulled counts there.
 */
export function planOdds(cfg: PullConfig, live: BannerChoice[], runs: Banner[], pulls: Pull[]): PlanOdds[] {
  const rate = cfg.topRate
  if (!rate) return []
  return (cfg.plan ?? []).flatMap((row, i) => {
    const type = bannerType(cfg, row.type)
    if (!type) return []
    const running = live.filter((b) => b.type === type.id)
    if (!running.length && row.whenRunning) return []
    const started = running.flatMap((b) => {
      const run = findRun(cfg, runs, b)
      return run && run.pulls > 0 ? [{ banners: [b], run }] : []
    })
    const fresh = running.filter((b) => !started.some((s) => s.banners[0] === b))
    const lines: { banners: BannerChoice[]; run: Banner | null }[] = fresh.length || !started.length ? [...started, { banners: fresh, run: null }] : started
    return lines.map(({ banners, run }) => {
      // Shared pity is wherever the player pulled last, on any banner of the group.
      const pity = run && type.carries === false ? runEnd(cfg, run, pulls).pity : startFor(cfg, type.id, runs, pulls).pity
      const got = run ? featuredGot(cfg, run, pulls, runs).size : 0
      const done = run ? pullsBefore(cfg, runs, run) + run.pulls : 0
      const focus = type.focus?.map((n) => Math.max(0, n - done))
      const claim = run ? claimLeft(cfg, run, pulls) : (type.claim ?? null)
      const spark = type.spark != null ? standing(cfg, type, runs, pulls, run).toSpark : null
      const sureBy = claim ?? spark
      const of = row.of ?? 1 // with one of them got already, the specific one is the one that's missing
      const rateUp = type.rateUp ?? 0
      const odds = oddsByPull(rate, type, { pity, share: rateUp / of, otherShare: got ? 0 : (rateUp * (of - 1)) / of, got, focus, sureBy })
      const at = row.of && type.focus ? Math.max(got, of - 1) : got
      const next = focus?.[at]
      const limit: Limit | null =
        sureBy != null ? { kind: 'by', pulls: sureBy, of: (claim != null ? type.claim : type.spark)! } : rateUp >= 1 && !row.of ? { kind: 'by', pulls: Math.max(0, type.hardPity - pity), of: type.hardPity, pity: true } : next != null ? { kind: 'next', pulls: next, of: type.focus![at] } : null
      return { key: `${i}|${run?.id ?? ''}`, row, type, banners, run, pity, done, got, odds, limit }
    })
  })
}
