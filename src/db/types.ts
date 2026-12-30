import type { CatalogItem, GameId, Grants, ItemCategory, PullKind } from '../games/types'
import type { CurrencyCode } from '../lib/money'

export interface PurchaseLine {
  /** Catalog or custom item id. */
  itemId: string
  /** Name at the time of purchase (items can be renamed later). */
  name: string
  category: ItemCategory
  qty: number
  /** List price per unit in home-currency minor units, tax included: what it costs on the official store. */
  unitPrice: number
  firstTimeDouble: boolean
  /** Bonuses missed (CatalogItem.missableBonus), already taken off `grants`. */
  missed?: number
  /** Total currency this line granted (qty, first-time double and missed bonuses already applied). */
  grants: Grants
}

export interface Purchase {
  id: string
  gameId: GameId
  /** Local date, YYYY-MM-DD. */
  date: string
  channelId: string
  /** Where it was bought when the channel is "Other" and the source wasn't saved as a channel. */
  otherSource?: string
  patch: string
  note: string
  /** Received as a gift: the currency counts, the spend doesn't. */
  gift: boolean
  /** What was paid, in the currency it was paid in (minor units). */
  paidAmount: number
  paidCurrency: CurrencyCode
  /** Paid currency → home currency, for the purchase date. Null when paid in home currency. */
  fxRate: number | null
  /** The date the rate is from (weekends use the last business day). */
  fxDate: string | null
  /** Card foreign-transaction fee used for the estimate (0.025 = 2.5%). */
  fxFee: number
  /** Actual home-currency charge from the bank statement, if entered. Overrides the estimate. */
  bankAmount: number | null
  /** Extra currency on top of the items, e.g. HoYo web-shop bonus Primogems. */
  bonusGrants: Grants
  /**
   * Bought inside the game with a game currency (e.g. HI3 B-Chips) instead of money: the
   * currency id. Then `paidAmount` and each line's `unitPrice` are amounts of that currency,
   * and the purchase costs no money of its own (the money was counted when the currency was bought).
   */
  paidWith?: string
  lines: PurchaseLine[]
  createdAt: string
  updatedAt: string
}

export interface CustomItem extends CatalogItem {
  gameId: GameId
}

export interface SettingRow {
  key: string
  value: unknown
}

export interface FxRateRow {
  /** `${date}:${from}:${to}` */
  key: string
  rate: number
  rateDate: string
  fetchedAt: string
}

export interface SnapshotRow {
  id: string
  createdAt: string
  reason: string
  data: string
}

/** One banner as the user pulled on it (a "run"). Pulls belong to one. */
export interface Banner {
  id: string
  gameId: GameId
  /** Banner type id from the game's pull settings (character, weapon, standard…). */
  type: string
  name: string
  /** Local date pulling started, YYYY-MM-DD. Orders runs. */
  startDate: string
  /** Featured top-rarity units. */
  featured: string[]
  /** Featured lower-rarity units (the 4★ rate-ups). */
  featuredMinor: string[]
  /** Pity carried in from the previous run of the same pity group. */
  startPity: number
  /** The next top-rarity pull is a sure featured one (a 50/50 was lost before this run). */
  startGuaranteed: boolean
  /** Counted pulls done on this run so far: the live counter. Free pulls aren't counted. */
  pulls: number
  note?: string
  /**
   * Local date this entry was started, when the banner was running. A banner pulled on again after another one
   * that shares its pity gets a new entry, and one without dated pulls still needs its place among them.
   */
  pulledFrom?: string
  /** The entries merged into this one, in order: where each began, so pity stays what it was. */
  joined?: JoinedPart[]
  createdAt: string
  updatedAt: string
}

/** An entry that was merged into another one of the same banner. Its pulls come after the first `after`. */
export interface JoinedPart {
  /** The entry's id from before, so adding an older file doesn't bring it back. */
  id: string
  after: number
  startPity: number
  startGuaranteed: boolean
  pulledFrom?: string
  createdAt: string
}

/**
 * Dupe tag set by hand: 'new' (first copy), a level (e.g. 3 for C3) or 'unknown' (not new,
 * level unknown: no tag). Later copies count on from it. Absent: worked out from history.
 * Levels past the max count on (Genshin weapons: 6 = R5+, or for an item whose copies are
 * tracked, the 2nd copy at R1; 23 = the 5th copy at R3).
 */
export type DupeOverride = 'new' | 'unknown' | number

/** One logged pull. Logs can be partial: pull numbers not logged are just gaps. */
export interface Pull {
  id: string
  gameId: GameId
  bannerId: string
  /** Pull number in the run (counted pulls). A free pull has the number of counted pulls before it. */
  n: number
  /** Free pull: doesn't count toward pity (Endfield's free 10-pull). */
  free?: boolean
  /** Bought in the banner's spark shop, for this much of its currency. Such a pull is also `free`. */
  spark?: number
  name: string
  rarity: number
  kind: PullKind
  dupe?: DupeOverride
  /** Local date pulled, when known. */
  date?: string
  createdAt: string
}

/** One maxed piece of gear (an artifact), as read off the game. */
export interface GearPiece {
  id: string
  gameId: GameId
  /** Slot, set and stat ids from the game's gear settings. */
  slot: string
  set: string
  main: string
  stars: number
  /** In the game's order. Values as shown: 7.4 for "7.4%". */
  substats: { id: string; value: number }[]
  createdAt: string
  /** Only on the player's beta account (calc/beta.ts). */
  beta?: boolean
}

/** A character added to the Loadouts tab. Ones with builds are shown there without this too. */
export interface RosterEntry {
  /** Game and character, so nobody is in it twice. */
  id: string
  gameId: GameId
  character: string
  createdAt: string
  /** One of the player's favorites, which come first. */
  pinned?: boolean
  /** Substats the game recommends for them (true) or doesn't (false), as far as seen on their screen. */
  recommended?: Record<string, boolean>
  /** The same by element, for characters who can change theirs. */
  recommendedFor?: Record<string, Record<string, boolean>>
  /** For them too: the element the player had open last, and who they chose to be (one of the game's `looks`). */
  element?: string
  look?: string
  /** Only on the player's beta account (calc/beta.ts). */
  beta?: boolean
}

/** A saved build: which piece a character wears in each slot. */
export interface Loadout {
  id: string
  gameId: GameId
  character: string
  /** For characters who can change theirs. Missing on ones saved before the app asked. */
  element?: string
  /** What it's for, like a team. Can be empty. */
  name: string
  /** Piece ids by slot. The same piece can be in several builds. */
  pieces: Record<string, string>
  /** Its place among the character's builds, once the player has moved one. Without it: after those, oldest first. */
  order?: number
  createdAt: string
  updatedAt: string
  /** Only on the player's beta account (calc/beta.ts). */
  beta?: boolean
}
