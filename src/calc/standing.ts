import type { BannerType, PullConfig } from '../games/types'
import type { Banner, Pull } from '../db/types'
import { entriesOf, firstStillSure, focusLeft, pullRows, pullsBefore, runEnd, sameBanner, startFor } from './pulls'

// Where each banner type stands now, for the Pull savings tab: pity, guarantee, and how many pulls
// at most until a featured top-rarity unit is certain. Games with a `plan` show odds.ts's table instead.

export interface Standing {
  type: BannerType
  /** Pulls since the last top-rarity pull. */
  pity: number
  /** Next top-rarity pull is the featured one (lost the last rate-up). */
  guaranteed: boolean
  /** That's left over from a lost rate-up, not only because a banner's first one is always featured. */
  owed: boolean
  /** The run on the banner running now, if the user has pulled on it. */
  current: Banner | null
  /** Pulls left to a certain top-rarity pull. */
  toHardPity: number
  /** Pulls at most until a featured unit is certain (by pity + guarantee, or spark); null if nothing guarantees one. */
  toFeatured: number | null
  /** Spark pulls left on the current banner (null when there's no spark, or it already gave a featured unit). */
  toSpark: number | null
  /** The most a featured unit can take, as a fixed number, and how much of it is done. Null if nothing guarantees one. */
  worst: WorstCase | null
}

export interface WorstCase {
  /** Pulls in all, from 0: a full pity (two on a 50/50 not lost yet), or the spark. */
  pulls: number
  /** How many of them are done. */
  built: number
  /** What counts them: the pity, or the pulls on one banner. */
  by: 'pity' | 'banner'
  /** The current banner's guarantee is used up, so this is about the next one. */
  next?: boolean
}

/**
 * Where a banner type stands. `current` is the user's run on the banner running now (null if they
 * haven't pulled on it yet: pity then comes from the history, as a new run would start).
 */
export function standing(cfg: PullConfig, type: BannerType, runs: Banner[], pulls: Pull[], current: Banner | null): Standing {
  // Shared pity is wherever the player pulled last, also when that was another banner.
  const state = current && type.carries === false ? runEnd(cfg, current, pulls) : startFor(cfg, type.id, runs, pulls)
  const toHardPity = Math.max(0, type.hardPity - state.pity)
  // Not pulled on yet, or none running: the first one there is still to come.
  const sureFirst = current ? firstStillSure(cfg, current, pulls, runs) : !!type.firstSure
  let toFeatured: number | null = null
  let worst: WorstCase | null = null
  if (type.featuredPity || (type.rateUp != null && (type.rateUp >= 1 || type.guarantee))) {
    const sure = type.featuredPity || type.rateUp! >= 1 || state.guaranteed || sureFirst
    worst = { pulls: sure ? type.hardPity : 2 * type.hardPity, built: Math.min(state.pity, type.hardPity), by: 'pity' }
    toFeatured = worst.pulls - worst.built
  }
  let toSpark: number | null = null
  if (type.spark != null) {
    const featured = current
      ? pullRows(cfg, entriesOf(cfg, runs, current), pulls.filter((p) => runs.some((r) => r.id === p.bannerId && sameBanner(cfg, r, current)))).filter((r) => !r.pull.free && (r.outcome === 'win' || r.outcome === 'guaranteed' || r.outcome === 'spark'))
      : []
    if (!featured.length || type.sparkAgain) {
      const last = featured.at(-1)
      const lastAt = last ? pullsBefore(cfg, runs, last.run) + last.pull.n : 0
      toSpark = Math.max(0, type.spark + lastAt - (current ? pullsBefore(cfg, runs, current) + current.pulls : 0))
      if (toFeatured == null || toSpark < toFeatured) {
        toFeatured = toSpark
        worst = { pulls: type.spark, built: type.spark - toSpark, by: 'banner' }
      }
    } else worst ??= { pulls: type.spark, built: 0, by: 'banner', next: true }
  }
  const guaranteed = state.guaranteed || sureFirst || (type.rateUp ?? 0) >= 1 || (!!current && focusLeft(cfg, current, pulls, runs) === 0)
  return { type, pity: state.pity, guaranteed, owed: state.guaranteed, current, toHardPity, toFeatured, toSpark, worst }
}
