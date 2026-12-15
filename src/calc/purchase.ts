import type { Purchase } from '../db/types'
import type { CatalogItem, GameConfig, Grants } from '../games/types'
import { HOME_CURRENCY, allocate, convert } from '../lib/money'

/** Worth of a set of grants in the game's primary currency. Unknown currencies count as 0. */
export function grantsValue(game: GameConfig, grants: Grants): number {
  let total = 0
  for (const [id, amount] of Object.entries(grants)) {
    const c = game.currencies.find((x) => x.id === id)
    if (c) total += amount * c.value
  }
  return total
}

export function addGrants(a: Grants, b: Grants, times = 1): Grants {
  const out: Grants = { ...a }
  for (const [id, amount] of Object.entries(b)) out[id] = (out[id] ?? 0) + amount * times
  return out
}

/**
 * Currency a line grants: qty × per-unit, with the first unit doubled if first-time double applies,
 * less any missed bonuses (CatalogItem.missableBonus).
 */
export function lineGrants(item: CatalogItem, qty: number, firstTimeDouble: boolean, missed = 0): Grants {
  // A first-time double only applies to one unit; any extra units get the normal amount.
  const out =
    firstTimeDouble && item.firstTimeGrants ? addGrants(item.firstTimeGrants, item.grants, qty - 1) : addGrants({}, item.grants, qty)
  const b = item.missableBonus
  if (b && missed > 0) out[b.currency] = Math.max(0, (out[b.currency] ?? 0) - b.amount * Math.min(missed, b.perUnit * qty))
  return out
}

/**
 * How much of a game currency is held, from purchases alone: bought with money minus spent in
 * game. Exact for currencies that can't be earned in game (HI3 B-Chips). Counts purchases up
 * to `asOf` (all when not given).
 */
export function currencyBalance(purchases: Purchase[], currencyId: string, asOf?: string): number {
  let n = 0
  for (const p of purchases) {
    if (asOf && p.date > asOf) continue
    if (p.paidWith === currencyId) n -= p.paidAmount
    else if (!p.paidWith) for (const l of p.lines) n += l.grants[currencyId] ?? 0
    n += p.bonusGrants[currencyId] ?? 0
  }
  return n
}

/** List price with sales tax applied (for games whose store adds tax on top). */
export function taxedPrice(price: number, game: GameConfig, salesTaxRate: number): number {
  if (!game.addsSalesTax || salesTaxRate <= 0) return price
  return Math.round(price * (1 + salesTaxRate))
}

/** Home-currency estimate from the paid amount: exchange rate plus card fee. */
export function estimateHome(p: Pick<Purchase, 'paidAmount' | 'paidCurrency' | 'fxRate' | 'fxFee'>): number | null {
  if (p.paidCurrency === HOME_CURRENCY) return p.paidAmount
  if (p.fxRate == null) return null
  const converted = convert(p.paidAmount, p.paidCurrency, HOME_CURRENCY, p.fxRate)
  return Math.round(converted * (1 + (p.fxFee ?? 0)))
}

export interface PurchaseAmounts {
  /** Official list total (home currency). 0 for gifts. */
  list: number
  /** What it actually cost (home currency). 0 for gifts. */
  spent: number
  /** list − spent. Negative if it cost more than the official price. */
  discount: number
  /** Where `spent` came from ("ingame": bought with a game currency, no money of its own). */
  source: 'home' | 'bank' | 'estimate' | 'gift' | 'unknown' | 'ingame'
  /** Total currency granted, in primary-currency units (items + bonus). */
  currency: number
}

export function purchaseAmounts(game: GameConfig, p: Purchase): PurchaseAmounts {
  const list = p.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0)
  const currency =
    p.lines.reduce((s, l) => s + grantsValue(game, l.grants), 0) + grantsValue(game, p.bonusGrants)
  if (p.gift) return { list: 0, spent: 0, discount: 0, source: 'gift', currency }
  if (p.paidWith) return { list: 0, spent: 0, discount: 0, source: 'ingame', currency }

  let spent: number
  let source: PurchaseAmounts['source']
  if (p.bankAmount != null) {
    spent = p.bankAmount
    source = 'bank'
  } else if (p.paidCurrency === HOME_CURRENCY) {
    spent = p.paidAmount
    source = 'home'
  } else {
    const est = estimateHome(p)
    spent = est ?? 0
    source = est == null ? 'unknown' : 'estimate'
  }
  return { list, spent, discount: list - spent, source, currency }
}

export interface LineAmounts {
  list: number
  spent: number
  discount: number
  currency: number
}

/** Splits a purchase's spend across its lines in proportion to their list prices. */
export function lineAmounts(game: GameConfig, p: Purchase): LineAmounts[] {
  const total = purchaseAmounts(game, p)
  const lists = p.lines.map((l) => (p.gift || p.paidWith ? 0 : l.unitPrice * l.qty))
  const spent = allocate(total.spent, lists)
  return p.lines.map((l, i) => ({
    list: lists[i],
    spent: spent[i],
    discount: lists[i] - spent[i],
    currency: grantsValue(game, l.grants),
  }))
}
