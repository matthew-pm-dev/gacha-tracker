import type { CustomItem, Purchase } from '../db/types'
import type { GameSettings } from '../db/settings'
import type { CatalogItem, GameConfig, Grants } from '../games/types'
import { monthKey, weekStart } from '../lib/dates'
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

/**
 * Purchases that already used up an item's limit (CatalogItem.limit) in the period `date`
 * falls in. Empty when there's room for one more (or the item has no limit).
 */
export function limitReached(item: CatalogItem, date: string, purchases: Purchase[], excludeId?: string): Purchase[] {
  if (!item.limit) return []
  const period = (d: string) => (item.limit!.per === 'week' ? weekStart(d) : monthKey(d))
  const same = purchases.filter(
    (p) => p.id !== excludeId && period(p.date) === period(date) && p.lines.some((l) => l.itemId === item.id),
  )
  const bought = same.reduce((s, p) => s + p.lines.filter((l) => l.itemId === item.id).reduce((a, l) => a + l.qty, 0), 0)
  return bought >= item.limit.count ? same : []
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

/**
 * Items that purchases use but the game's list doesn't have (e.g. a one-off bundle later
 * removed from the built-in list, or a custom item missing from an imported file).
 * Returned as custom items rebuilt from the purchase lines, under the same id, so the
 * purchases keep working and the item shows in the game's list. Newest purchase wins.
 */
export function orphanItems(game: GameConfig, custom: CustomItem[], purchases: Purchase[]): CustomItem[] {
  const known = new Set([...game.catalog.map((i) => i.id), ...custom.filter((c) => c.gameId === game.id).map((c) => c.id)])
  const found = new Map<string, CustomItem>()
  const sorted = purchases.filter((p) => p.gameId === game.id).sort((a, b) => a.date.localeCompare(b.date))
  for (const p of sorted) {
    for (const l of p.lines) {
      if (known.has(l.itemId) || l.qty < 1) continue
      // A first-time double gives more than the item normally does: use it only if nothing else.
      if (l.firstTimeDouble && found.has(l.itemId)) continue
      const grants: Grants = {}
      for (const [id, n] of Object.entries(l.grants)) grants[id] = Math.round(n / l.qty)
      const tax = game.addsSalesTax ? (game.defaultSalesTaxRate ?? 0) : 0
      found.set(l.itemId, {
        id: l.itemId,
        gameId: game.id,
        name: l.name,
        category: l.category,
        // unitPrice includes sales tax; item prices are before tax for stores that add it.
        // Items bought with a game currency keep their cost in that currency.
        price: p.paidWith ? l.unitPrice : Math.round(l.unitPrice / (1 + tax)),
        grants,
        ...(p.paidWith ? { paidWith: p.paidWith } : {}),
      })
    }
  }
  return [...found.values()]
}
