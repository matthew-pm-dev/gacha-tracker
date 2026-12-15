import type { CustomItem } from '../db/types'
import type { GameSettings } from '../db/settings'
import type { CatalogItem, GameConfig } from '../games/types'
import { HOME_CURRENCY, type CurrencyCode } from '../lib/money'

export interface ResolvedItem extends CatalogItem {
  custom: boolean
  /** Built-in prices, to show when the user has overridden them. */
  defaultPrice: number
  defaultOtherPrices: Partial<Record<CurrencyCode, number>>
  hidden: boolean
}

/** Key in GameSettings.priceOverrides: the item id for the home currency, `${id}:${currency}` otherwise. */
export function overrideKey(itemId: string, currency: CurrencyCode): string {
  return currency === HOME_CURRENCY ? itemId : `${itemId}:${currency}`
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
  const o = settings.priceOverrides
  return all.map((i) => {
    const otherPrices: Partial<Record<CurrencyCode, number>> = { ...i.otherPrices }
    for (const [key, value] of Object.entries(o)) {
      const [id, cur] = key.split(':')
      if (id === i.id && cur) otherPrices[cur as CurrencyCode] = value
    }
    return {
      ...i,
      defaultPrice: i.price,
      defaultOtherPrices: i.otherPrices ?? {},
      price: o[i.id] ?? i.price,
      otherPrices,
      hidden: i.retired === true || settings.hiddenItems.includes(i.id),
    }
  })
}

/** Official price of an item in a currency, or undefined if unknown. */
export function officialPrice(item: CatalogItem, currency: CurrencyCode): number | undefined {
  return currency === HOME_CURRENCY ? item.price : item.otherPrices?.[currency]
}
