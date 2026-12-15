import type { CurrencyCode } from '../lib/money'

export type GameId = 'zzz' | 'genshin' | 'hsr' | 'hi3' | 'endfield' | 'arknights'

export type ItemCategory = 'subscription' | 'battlepass' | 'topup' | 'bundle' | 'other'

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  subscription: 'Subscription',
  battlepass: 'Battle pass',
  topup: 'Top-up',
  bundle: 'Bundle',
  other: 'Other',
}

export const CATEGORY_ORDER: ItemCategory[] = ['subscription', 'battlepass', 'topup', 'bundle', 'other']

/** An in-game currency. `value` is its worth in the game's primary currency (e.g. 1 Master Tape = 160 Polychrome). */
export interface GameCurrency {
  id: string
  name: string
  value: number
}

/** Currency amounts granted, keyed by currency id. */
export type Grants = Record<string, number>

export interface CatalogItem {
  id: string
  name: string
  category: ItemCategory
  /**
   * Official list price in home currency (CAD) minor units, before sales tax if the game adds it
   * (see GameConfig.addsSalesTax). Discounts are always measured against this.
   */
  price: number
  /** Official prices in other currencies (minor units, as charged there). Used to pre-fill the amount paid. */
  otherPrices?: Partial<Record<CurrencyCode, number>>
  /** Amount (in primary-currency units) that %-based store bonuses apply to, e.g. 6480 for the 8,080 pack. */
  promoBase?: number
  grants: Grants
  /** Top-up tiers: what the first-time double grants instead of `grants`. */
  firstTimeGrants?: Grants
  /** Subscriptions: how many days one purchase lasts. */
  durationDays?: number
  /** Hidden from the add-purchase dropdown (still counted in history). */
  retired?: boolean
  /**
   * The same item sold under a new name each time (e.g. Endfield's banner 10-pull bundle).
   * The form asks for this time's name; it shows in history, while summaries group under `name`.
   */
  nameEachTime?: string
  /** Added after the typed name (e.g. " HH Bundle"), so only the varying part is typed. */
  nameSuffix?: string
}

export interface Channel {
  id: string
  name: string
  /** Default "paid in" currency. The user can override it per channel in the game's settings. */
  defaultCurrency: CurrencyCode
  /** Sold by the game company at official prices, so the amount paid can be pre-filled. */
  official?: boolean
}

export interface GameConfig {
  id: GameId
  name: string
  shortName: string
  /** Shown in the sidebar while a game has no config yet. */
  available: boolean
  primaryCurrency: string
  currencies: GameCurrency[]
  /** Primary-currency cost of one pull. */
  pullCost: number
  pullName: string
  channels: Channel[]
  catalog: CatalogItem[]
  /**
   * True if the official home-currency store adds sales tax on top of the shown price
   * (Endfield). The rate is a user setting. HoYo prices already include tax.
   */
  addsSalesTax?: boolean
  /** Starting sales tax rate (0.05 = 5%) until the user changes it on the Prices page. */
  defaultSalesTaxRate?: number
}
