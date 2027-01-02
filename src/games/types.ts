import type { BankConfig } from '../calc/bank'
import type { CurrencyCode } from '../lib/money'
import type { EventsConfig } from './events/types'
import type { GearConfig } from './gear/types'
import type { PullKind } from './pulldata/types'
import type { RecruitConfig } from './recruit/types'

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

export type { PullKind }

export type RarityColor = 'orange' | 'red' | 'gold' | 'purple' | 'blue' | 'green'

/** How copies of the same thing are written: Genshin C0–C6 for characters (first copy C0), R1–R5 for weapons. */
export interface DupeRule {
  prefix: string
  /** Level of the first copy. */
  start: number
  /** Highest level; later copies show e.g. "C6+" (or a new copy, for items whose copies are tracked). */
  max: number
  /** Names for the levels from start to max, instead of prefix + number (HI3 AstralOps: S, SS, SSS). */
  labels?: string[]
  /** What a copy past the max is called, instead of "C6+" (HI3 equipment: "dupe"). */
  pastMaxLabel?: string
}

/** A kind of banner and its pity rules. */
/** How the second rarity (4★, A-rank, Endfield 5★) drops on a banner. */
export interface DropRates {
  /** Chance per pull (Genshin character banner 5.1%). */
  mid: number
  /** One of that rarity or better is certain within this many pulls (10). */
  midEvery: number
  /** Only the first `midEvery` pulls of a banner promise one, not every so many (Arknights). */
  midOnce?: boolean
  /** Chance a second-rarity pull is one of the banner's featured ones (0.5; 0.75 on weapon banners). */
  midRateUp?: number
  /** Kinds a second-rarity pull can be. Default: every kind the game has. */
  midKinds?: PullKind[]
}

export interface BannerType {
  id: string
  name: string
  /** What its featured top-rarity pulls are. */
  kind: PullKind
  /** Every kind the banner is for, when more than one (HI3 equipment: weapons and stigmata). Default: [kind]. */
  kinds?: PullKind[]
  /**
   * Pity counts to the featured item, not to a rarity (HI3: the featured weapon by 60, while
   * stigmata of the same rarity don't reset it). Featured pulls are then the "top" ones.
   */
  featuredPity?: boolean
  /** Banner types with the same group share pity and guarantee (Genshin's two character banners). Default: its own id. */
  pityGroup?: string
  /** A top-rarity pull is certain by this pull. */
  hardPity: number
  /** Pull from which the top-rarity chance starts rising. */
  softPity?: number
  /** Chance a top-rarity pull is a featured one (0.5 = 50/50, 0.75 = 75/25, 1 = nothing else of that rarity). Absent: nothing is featured (standard banner). */
  rateUp?: number
  /** Losing the rate-up makes the next top-rarity pull a featured one. */
  guarantee?: boolean
  /** A featured unit is certain by this many pulls on one banner; resets each banner (Endfield's 120). */
  spark?: number
  /** The spark counts again from each featured unit, instead of once per banner (Arknights collabs). */
  sparkAgain?: boolean
  /**
   * After this many pulls on one banner without a featured unit, the next top-rarity pull is one. A second number is
   * for the other featured unit, when only one came by then. Never carries (Arknights: 150, 300).
   */
  focus?: number[]
  /** The first featured unit is given as an extra at this many pulls on one banner, once, whatever was pulled. No effect on pity (Arknights limited: 300). */
  claim?: number
  /** The banner has a spark shop: every pull gives one of its currency. What its featured units cost there, by rarity (Arknights limited). */
  shop?: { top: number; mid: number }
  /** Not a banner: another way to get units (Arknights' recruitment). Each entry is one unit, picked from `units`. */
  outside?: { button: string; units: string[] }
  /** The player chooses the banner's featured units from the listed ones: how many top-rarity and second-rarity ones. */
  choose?: [top: number, mid: number]
  /** Goes by its title, as it features too many units to be named after them (Joint Operation). */
  titled?: boolean
  /** Has dates though nothing on it is featured: what the list calls featured is all it can give (Arknights' Celebration). */
  dated?: boolean
  /** Which of the pull data's midPools it gives at random. */
  pool?: string
  /**
   * What a pull's number on the history means: 'pity' (default, pulls since the last top-rarity
   * one, with the pity carried in) or 'banner' (its place on the banner, where the total is what
   * players go by: Endfield's 120 spark, HI3 equipment pulled until the weapon comes).
   */
  numberBy?: 'pity' | 'banner'
  /** No longer runs (HI3's part 1 supplies): kept for the history, no Pity card. */
  retired?: boolean
  /** The first top-rarity pull of each banner is a featured one, whatever came before, and leaves the guarantee as it was (ZZZ's Rescreening). */
  firstSure?: boolean
  /** Each one is there once and stays (HSR's Fate warps): it's recognized by what it features, whatever first day it was logged with. */
  openEnded?: boolean
  /** On the banner picker, all of these are behind one card with this name. */
  pickerGroup?: string
  /** Not everyone pulls on it. Its Pity card shows while one runs or something is left there ('running'), or once it was pulled on ('pulled'); its button on the Pull tracker once it was. */
  sideline?: 'running' | 'pulled'
  /** The banner type these were listed as before they got their own: saved runs are moved (see movedRuns). */
  splitFrom?: string
  /** Pity carries over to the next banner of the same group. Default true. */
  carries?: boolean
  /**
   * A loss can also be to a past limited unit (Endfield operators): a non-featured pull not in
   * the game's standardPool counts as "lost to limited" instead of a plain loss. The number: how many
   * banners of this type after its own a unit stays in that pool.
   */
  lossToLimited?: number
  /** Only multi-pulls of this size (Endfield's Arsenal: 10 at a time). Default: single pulls and 10-pulls. */
  pullsOf?: number
  /** Free pulls the banner gives that don't count toward pity, nor use up the spark (Endfield: a free 10-pull per banner). */
  freePulls?: number
  /** Ends with the n-th banner of another type, counted from the one it starts with (Endfield's weapon issues: 3 Chartered banners). */
  lasts?: { banners: number; of: string }
  /** Its cards' art has the weapon on the right (HI3): the shade over it is lighter there, and the owner's line short enough to stay off it. */
  weaponArt?: boolean
  /** Pull bank group that pays for it (Pull savings tab). Default: the first group. One that doesn't exist ('none'): the bank can't tell. */
  bankGroup?: string
  /** Nothing of note drops but the banner's own items (HI3 part 2), so the quick picks offer only those. */
  onlyFeatured?: boolean
  /** Other drops worth logging, offered after the featured ones (HI3 AstralOp: Einstein's Torus x30). */
  extraPicks?: { name: string; rarity: number; kind: PullKind }[]
  /** Something featured for the first time is listed before the reruns (HI3: a new Divine Key comes before them). */
  newFirst?: boolean
  /** Said below the worst case on its Pity card, when the game has a choice the app doesn't know (Genshin's charted weapon). */
  worstNote?: string
  /** Second-rarity drop rules, used to fill unlogged pulls realistically (display only). */
  rates?: DropRates
}

/** A line of the planning table on the Pull savings tab: the chance of a featured unit on one kind of banner. */
export interface PlanRow {
  /** Banner type id. */
  type: string
  name: string
  /** Which featured unit counts, when a banner has several ("either one"). */
  goal?: string
  /** One specific unit out of this many featured ones. Absent: any of them counts. */
  of?: number
  /** Only listed while such a banner is running. */
  whenRunning?: boolean
}

/** Pull tracking rules for a game. */
export interface PullConfig {
  /** Rarities from highest to lowest, e.g. [5, 4, 3]. The first is the "top rarity" that pity counts. */
  rarities: number[]
  /** Display names when the game doesn't use stars (ZZZ: 4 = S, 3 = A, 2 = B). Default "5★". */
  rarityNames?: Record<number, string>
  kinds: Partial<Record<PullKind, { name: string; dupe: DupeRule }>>
  /**
   * How the Pull tracker is split: 'banners' (default) flips between banner types with buttons;
   * 'kinds' keeps every banner in one list with an on/off button per kind (HI3, where the weapon is
   * pulled with the battlesuit).
   */
  view?: 'banners' | 'kinds'
  bannerTypes: BannerType[]
  /** Chance of a top-rarity pull, and how much each pull from the soft pity on adds to it. Needed for `plan`. */
  topRate?: { base: number; step: number }
  /** Pull savings shows one table with the chances on each kind of banner, instead of a pity card per banner type. */
  plan?: PlanRow[]
  /** The Pull tracker's buttons, where one per banner type would be too many. Every type belongs to one. */
  tabs?: { id: string; name: string; types: string[] }[]
  /** Banner types whose stats are always shown on the Pull tracker, where there are too many: the rest is folded. */
  statsFirst?: string[]
  /** Names shown with a title (Anastasya → Tsaritsa Anastasya). Display only: the data keeps the plain name. */
  displayNames?: Record<string, string>
  /** Things banners give that aren't units or gear (upgrade materials): copies mean nothing, so no dupe tag. */
  materials?: string[]
  /** Top-rarity units in the standard pool. Only needed for banner types with lossToLimited. */
  standardPool?: string[]
  /** Rarity colors as the game shows them. Default: top gold, then purple, then blue. */
  rarityColors?: Record<number, RarityColor>
  /**
   * Items worth more than one maxed copy, tracked as copies by default: past the max a new copy
   * starts (Favonius weapons: x7 R2 = the 7th lance, at R2). The user can switch any item on or off.
   */
  copyItems?: string[]
}

/** Helpers for playing the game (the Utilities tab). */
export interface UtilitiesConfig {
  /** Arknights' recruitment: reads the tags off the screen and finds guaranteed combos. */
  recruit?: RecruitConfig
}

/**
 * What a game's publisher wants shown wherever its name or art is used. Required, so a game can't be added without
 * reading its fan content rules first: docs/FAN-CONTENT.md.
 */
export interface FanNotice {
  /** The publisher's own wording where it has one. Don't rephrase it. */
  text: string
  /** The official page with the rules it comes from. */
  rules: string
}

export interface GameConfig {
  id: GameId
  name: string
  shortName: string
  /** Shown at the bottom of every page with this game on it (`LegalNotice.tsx`). */
  notice: FanNotice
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
  /** Pull tracking rules (the Pull tracker tab). */
  pulls?: PullConfig
  /** Events and end game resets (the Events tab). */
  events?: EventsConfig
  utilities?: UtilitiesConfig
  /** Saving and finding gear, on the Loadouts tab. */
  gear?: GearConfig
  /** Loadouts are planned but not built: the tab is there, with an "under construction" page. */
  gearSoon?: { icon: GearConfig['icon']; title: string }
  /** Starting sales tax rate (0.05 = 5%) until the user changes it on the Prices page. */
  defaultSalesTaxRate?: number
}
