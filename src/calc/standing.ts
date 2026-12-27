import type { BannerType, PullConfig } from '../games/types'
import type { Banner, Pull } from '../db/types'
import { claimLeft, focusLeft, nextIsFeatured, pullRows, runEnd, startFor } from './pulls'

// Where each banner type stands now, for the Pull savings tab: pity, guarantee, and how many pulls
// at most until a featured top-rarity unit is certain.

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
  /** Pulls until the next top-rarity pull is a featured one for sure (BannerType.focus); null when there's none left. */
  toFocus: number | null
  /** Pulls until the current banner gives its free featured unit (null when there's none, or it was taken). */
  toClaim: number | null
}

/**
 * Where a banner type stands. `current` is the user's run on the banner running now (null if they
 * haven't pulled on it yet: pity then comes from the history, as a new run would start).
 */
export function standing(cfg: PullConfig, type: BannerType, runs: Banner[], pulls: Pull[], current: Banner | null): Standing {
  const state = current ? runEnd(cfg, current, pulls) : startFor(cfg, type.id, runs, pulls)
  const toHardPity = Math.max(0, type.hardPity - state.pity)
  let toFeatured: number | null = null
  if (type.featuredPity) toFeatured = toHardPity
  else if (type.rateUp != null && type.rateUp >= 1) toFeatured = toHardPity
  else if (type.rateUp != null && type.guarantee) toFeatured = state.guaranteed ? toHardPity : toHardPity + type.hardPity
  let toSpark: number | null = null
  if (type.spark != null) {
    const featured = current
      ? pullRows(cfg, [current], pulls.filter((p) => p.bannerId === current.id)).filter((r) => r.outcome === 'win' || r.outcome === 'guaranteed' || r.outcome === 'spark')
      : []
    if (!featured.length || type.sparkAgain) {
      toSpark = Math.max(0, type.spark + (featured.at(-1)?.pull.n ?? 0) - (current?.pulls ?? 0))
      toFeatured = toFeatured == null ? toSpark : Math.min(toFeatured, toSpark)
    }
  }
  const toFocus = current ? focusLeft(cfg, current, pulls) : (type.focus?.[0] ?? null)
  // An off-rate one can still come on the last pull before it, and starts the pity over.
  if (toFocus != null) toFeatured = toFocus ? toFocus + type.hardPity : toHardPity
  const toClaim = current ? claimLeft(cfg, current, pulls) : (type.claim ?? null)
  if (toClaim != null) toFeatured = toClaim
  const guaranteed = current ? nextIsFeatured(cfg, current, pulls) : state.guaranteed || (type.rateUp ?? 0) >= 1
  return { type, pity: state.pity, guaranteed, current, toHardPity, toFeatured, toSpark, toFocus, toClaim }
}
