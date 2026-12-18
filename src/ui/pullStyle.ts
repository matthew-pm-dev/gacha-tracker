import type { PullConfig, PullKind, RarityColor } from '../games/types'

const DEFAULT_COLORS: RarityColor[] = ['gold', 'purple', 'blue', 'green']

/** The color a rarity shows in, as the game shows it (Endfield 6★ red, Genshin 3★ blue…). */
export function rarityColor(cfg: PullConfig, rarity: number): RarityColor {
  const set = cfg.rarityColors?.[rarity]
  if (set) return set
  const i = cfg.rarities.indexOf(rarity)
  return DEFAULT_COLORS[i >= 0 ? i : cfg.rarities.length] ?? 'blue'
}

/**
 * CSS classes for a pulled item's name: its rarity color, muted when it's another kind than the
 * banner's (weapons on a character banner, characters on a weapon banner) so the pulls the
 * banner is for stand out. Top rarity is never muted.
 */
export function pullClass(cfg: PullConfig, rarity: number, kind: PullKind, bannerKinds: PullKind[] | undefined): string {
  const top = rarity === cfg.rarities[0]
  return `rarity-${rarityColor(cfg, rarity)}${top ? ' top' : ''}${!top && bannerKinds && !bannerKinds.includes(kind) ? ' off-kind' : ''}`
}
