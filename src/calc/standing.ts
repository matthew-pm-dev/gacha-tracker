import type { BannerType, PullConfig } from '../games/types'
import type { Banner, Pull } from '../db/types'
import { entriesOf, focusLeft, pullRows, pullsBefore, runEnd, sameBanner, startFor } from './pulls'

// Where each banner type stands now, for the Pull savings tab: pity, guarantee, and how many pulls
// at most until a featured top-rarity unit is certain. Games with a `plan` show odds.ts's table instead.

export interface Standing {
  type: BannerType
  /** Pulls since the last top-rarity pull. */
  pity: number
  /** Next top-rarity pull is the featured one (lost the last rate-up). */
  guaranteed: boolean
  /** The run on the banner running now, if the user has pulled on it. */
  current: Banner | null
  /** Pulls left to a certain top-rarity pull. */
  toHardPity: number
  /** Pulls at most until a featured unit is certain (by pity + guarantee, or spark); null if nothing guarantees one. */
  toFeatured: number | null
  /** Spark pulls left on the current banner (null when there's no spark, or it already gave a featured unit). */
  toSpark: number | null
}

/**
 * Where a banner type stands. `current` is the user's run on the banner running now (null if they
 * haven't pulled on it yet: pity then comes from the history, as a new run would start).
 */
export function standing(cfg: PullConfig, type: BannerType, runs: Banner[], pulls: Pull[], current: Banner | null): Standing {
  // Shared pity is wherever the player pulled last, also when that was another banner.
  const state = current && type.carries === false ? runEnd(cfg, current, pulls) : startFor(cfg, type.id, runs, pulls)
  const toHardPity = Math.max(0, type.hardPity - state.pity)
  let toFeatured: number | null = null
  if (type.featuredPity) toFeatured = toHardPity
  else if (type.rateUp != null && type.rateUp >= 1) toFeatured = toHardPity
  else if (type.rateUp != null && type.guarantee) toFeatured = state.guaranteed ? toHardPity : toHardPity + type.hardPity
  let toSpark: number | null = null
  if (type.spark != null) {
    const featured = current
      ? pullRows(cfg, entriesOf(cfg, runs, current), pulls.filter((p) => runs.some((r) => r.id === p.bannerId && sameBanner(cfg, r, current)))).filter((r) => r.outcome === 'win' || r.outcome === 'guaranteed' || r.outcome === 'spark')
      : []
    if (!featured.length || type.sparkAgain) {
      const last = featured.at(-1)
      const lastAt = last ? pullsBefore(cfg, runs, last.run) + last.pull.n : 0
      toSpark = Math.max(0, type.spark + lastAt - (current ? pullsBefore(cfg, runs, current) + current.pulls : 0))
      toFeatured = toFeatured == null ? toSpark : Math.min(toFeatured, toSpark)
    }
  }
  const guaranteed = state.guaranteed || (type.rateUp ?? 0) >= 1 || (!!current && focusLeft(cfg, current, pulls, runs) === 0)
  return { type, pity: state.pity, guaranteed, current, toHardPity, toFeatured, toSpark }
}
