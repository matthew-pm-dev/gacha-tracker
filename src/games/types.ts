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
  /** Default list price in home currency minor units, before sales tax if the game adds it (see GameConfig.addsSalesTax). */
  price: number
  grants: Grants
  /** Top-up tiers: what the first-time double grants instead of `grants`. */
  firstTimeGrants?: Grants
  /** Subscriptions: how many days one purchase lasts. */
  durationDays?: number
  /** Hidden from the add-purchase dropdown (still counted in history). */
  retired?: boolean
}

export interface Channel {
  id: string
  name: string
  defaultCurrency: CurrencyCode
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
}
