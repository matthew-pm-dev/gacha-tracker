import type { CustomItem } from '../db/types'
import type { GameSettings } from '../db/settings'
import type { CatalogItem, GameConfig } from '../games/types'

export interface ResolvedItem extends CatalogItem {
  custom: boolean
  /** Built-in default price, to show when overridden. */
  defaultPrice: number
  hidden: boolean
}

/** The game's catalog plus custom items, with the user's price overrides and hidden flags applied. */
export function resolveItems(
  game: GameConfig,
  customItems: CustomItem[],
  settings: Pick<GameSettings, 'priceOverrides' | 'hiddenItems'>,
): ResolvedItem[] {
  const all: (CatalogItem & { custom: boolean })[] = [
    ...game.catalog.map((i) => ({ ...i, custom: false })),
    ...customItems.filter((i) => i.gameId === game.id).map((i) => ({ ...i, custom: true })),
  ]
  return all.map((i) => ({
    ...i,
    defaultPrice: i.price,
    price: settings.priceOverrides[i.id] ?? i.price,
    hidden: i.retired === true || settings.hiddenItems.includes(i.id),
  }))
}
