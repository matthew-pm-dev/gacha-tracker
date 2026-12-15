import type { CatalogItem, GameId, Grants, ItemCategory } from '../games/types'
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
  /** Total currency this line granted (qty and first-time double already applied). */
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
