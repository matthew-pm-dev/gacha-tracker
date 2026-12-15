import type { BankConfig } from '../calc/bank'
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
  /**
   * For currencies that don't count as pulls (value 0) but are bought with real money:
   * their worth in the primary currency, used only to split a mixed bundle's cost
   * between pulls and this currency (e.g. Endfield Arsenal Tickets: 3 Oroberyl).
   */
  splitValue?: number
  /** How many of this currency one pull on its own banner costs (shows a cost per pull for it). */
  pullCost?: number
  /**
   * Can only be bought, never earned in game (HI3 B-Chips): the amount held is worked out
   * exactly from purchases minus what was spent.
   */
  purchaseOnly?: boolean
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
  /**
   * Bought in game with this game currency (e.g. 'bchip') instead of money. Then `price` is
   * the cost in that currency, not CAD.
   */
  paidWith?: string
  /**
   * Part of what the item gives that can be missed (HI3 Monthly Card: 500 Crystals for every
   * 15 days claimed). `grants` assumes none are missed; the purchase form asks how many were.
   */
  missableBonus?: { currency: string; amount: number; perUnit: number; label: string }
  /** Can be bought this many times per week (weeks start Monday) or calendar month. */
  limit?: { count: number; per: 'week' | 'month' }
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
  /** Work in progress: usable, but only part of the store is set up (shows a WIP tag). */
  wip?: boolean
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
  /**
   * Currency the official store sets its prices in, when it isn't the home currency
   * (Arknights global: USD everywhere). The CAD list price is then the item's
   * `otherPrices` in this currency converted at the purchase date's exchange rate.
   */
  listCurrency?: CurrencyCode
  /** Pull bank: currencies held and how they turn into pulls (limited pulls only). */
  bank?: BankConfig
  /** Starting sales tax rate (0.05 = 5%) until the user changes it on the Prices page. */
  defaultSalesTaxRate?: number
}
