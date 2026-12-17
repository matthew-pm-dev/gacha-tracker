import type { PullConfig, PullKind } from '../games/types'

/**
 * CSS classes for a pulled item's name: its rarity color, muted when it's the other kind than
 * the banner's (weapons on a character banner, characters on a weapon banner) so the pulls the
 * banner is for stand out. Top rarity is never muted.
 */
export function pullClass(cfg: PullConfig, rarity: number, kind: PullKind, bannerKind: PullKind | undefined): string {
  const top = rarity === cfg.rarities[0]
  const tier = top ? 'top' : rarity === cfg.rarities[1] ? 'mid' : 'low'
  return `rarity-${tier}${!top && bannerKind && kind !== bannerKind ? ' off-kind' : ''}`
}
