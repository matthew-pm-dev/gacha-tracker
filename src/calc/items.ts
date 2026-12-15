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
  settings: Pick<GameSettings, 'priceOverrides' | 'hiddenItems'> & Partial<Pick<GameSettings, 'shownItems'>>,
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
      hidden: (i.retired === true && !settings.shownItems?.includes(i.id)) || settings.hiddenItems.includes(i.id),
    }
  })
}

/** Lowercase letters and digits only, so "10-Pull Bundle" and "10 pull bundle" compare equal. */
export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export interface ItemDraft {
  name: string
  /** Official CAD price, minor units (null if not entered yet). */
  price: number | null
  /** Currency id → amount per unit. */
  grants: Record<string, number>
}

/**
 * Existing items that look like the one being added: same or overlapping name,
 * or the same price giving the same currency. Used to warn before creating a duplicate.
 */
export function findSimilarItems(items: CatalogItem[], draft: ItemDraft): CatalogItem[] {
  const n = normalizeName(draft.name)
  const grantKey = (g: Record<string, number>) =>
    Object.entries(g)
      .filter(([, v]) => v)
      .sort()
      .map(([k, v]) => `${k}=${v}`)
      .join(',')
  const draftGrants = grantKey(draft.grants)
  return items.filter((i) => {
    const m = normalizeName(i.name)
    if (n.length >= 3 && m.length >= 3 && (m === n || m.includes(n) || n.includes(m))) return true
    return draft.price != null && draftGrants !== '' && i.price === draft.price && grantKey(i.grants) === draftGrants
  })
}

/** Official price of an item in a currency, or undefined if unknown. */
export function officialPrice(item: CatalogItem, currency: CurrencyCode): number | undefined {
  return currency === HOME_CURRENCY ? item.price : item.otherPrices?.[currency]
}

/** Full line name for an item sold under a new name each time: typed part + suffix ("Wild Roamer" → "Wild Roamer HH Bundle"). */
export function eachTimeName(item: CatalogItem, typed: string): string {
  const part = eachTimePart(item, typed)
  return part ? part + (item.nameSuffix ?? '') : item.name
}

/** The typed part of such a name: the suffix taken off if it was typed or stored with it. */
export function eachTimePart(item: CatalogItem, name: string): string {
  const t = name.trim()
  const suffix = item.nameSuffix?.trim()
  if (suffix && t.toLowerCase().endsWith(suffix.toLowerCase())) return t.slice(0, -suffix.length).trim()
  return t === item.name ? '' : t
}
