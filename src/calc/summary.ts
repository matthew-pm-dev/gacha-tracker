import type { Purchase } from '../db/types'
import type { CatalogItem, GameConfig, Grants, ItemCategory } from '../games/types'
import { addDays, daysBetween, monthKey } from '../lib/dates'
import { VERSIONS } from '../games/versions'
import { channelKey } from './channels'
import { patchOn } from './patches'
import { addGrants, grantsValue, lineAmounts, purchaseAmounts } from './purchase'

export interface Bucket {
  count: number
  spent: number
  list: number
  discount: number
  currency: number
}

const emptyBucket = (): Bucket => ({ count: 0, spent: 0, list: 0, discount: 0, currency: 0 })

function add(b: Bucket, x: { spent: number; list: number; discount: number; currency: number }, count = 1) {
  b.count += count
  b.spent += x.spent
  b.list += x.list
  b.discount += x.discount
  b.currency += x.currency
}

export interface ItemBucket extends Bucket {
  itemId: string
  name: string
  category: ItemCategory
  /** Units bought with the first-time double. */
  firstTimeCount: number
}

/** What was bought in game with one game currency (HI3 B-Chips). */
export interface InGameSpend {
  /** The game currency spent, e.g. 'bchip'. */
  currencyId: string
  /** Amount of it bought with money, and amount spent in game. */
  bought: number
  spent: number
  /** Money those spends stand for, at the average price paid for the currency (home-currency cents). */
  estCost: number
  /** Primary currency the spends gave. */
  currency: number
  items: { itemId: string; name: string; category: ItemCategory; count: number; spent: number; estCost: number; currency: number }[]
}

export interface Summary {
  /** Spending of game currencies inside the game (purchases with paidWith), one entry per currency. */
  inGame: InGameSpend[]
  totals: Bucket & {
    giftCount: number
    /** Spend on purchases that give pull currency (cost per pull leaves out e.g. HI3 B-Chips). */
    pullSpent: number
    /** Amounts of currencies that don't convert to pulls (value 0), e.g. HI3 B-Chips. */
    otherCurrencies: Record<string, number>
    /** Spend put toward each of those currencies (mixed bundles split by value). */
    otherSpent: Record<string, number>
    discountRate: number
    pulls: number
    costPerPull: number
    startDate: string | null
    daysActive: number
    spentPerDay: number
    currencyPerDay: number
  }
  byItem: ItemBucket[]
  byCategory: Map<ItemCategory, Bucket>
  byChannel: Map<string, Bucket>
  byPatch: Map<string, Bucket>
  byMonth: Map<string, Bucket>
}

/**
 * Splits what was spent on a purchase between pulls and side currencies (e.g. Arsenal
 * Tickets) in proportion to their value. Currencies with no value at all (HI3 B-Chips)
 * take no share; a purchase of only those counts toward neither.
 */
export function splitSpend(game: GameConfig, grants: Grants[], spent: number): { pulls: number; other: Record<string, number> } {
  let pullValue = 0
  const side: Record<string, number> = {}
  for (const g of grants) {
    for (const [id, n] of Object.entries(g)) {
      const c = game.currencies.find((x) => x.id === id)
      if (!c) continue
      if (c.value > 0) pullValue += n * c.value
      else if (c.splitValue) side[id] = (side[id] ?? 0) + n * c.splitValue
    }
  }
  const total = pullValue + Object.values(side).reduce((a, b) => a + b, 0)
  if (total === 0) return { pulls: 0, other: {} }
  const other: Record<string, number> = {}
  for (const [id, v] of Object.entries(side)) other[id] = (spent * v) / total
  return { pulls: (spent * pullValue) / total, other }
}

export function summarize(
  game: GameConfig,
  purchases: Purchase[],
  opts: { startDate: string | null; today: string },
): Summary {
  const totals = emptyBucket()
  let giftCount = 0
  let pullSpent = 0
  const otherCurrencies: Record<string, number> = {}
  const otherSpent: Record<string, number> = {}
  const sideIds = new Set(game.currencies.filter((c) => c.value === 0).map((c) => c.id))
  const byItem = new Map<string, ItemBucket>()
  const byCategory = new Map<ItemCategory, Bucket>()
  const byChannel = new Map<string, Bucket>()
  const byPatch = new Map<string, Bucket>()
  const byMonth = new Map<string, Bucket>()
  const bucket = <K>(m: Map<K, Bucket>, k: K) => {
    let b = m.get(k)
    if (!b) m.set(k, (b = emptyBucket()))
    return b
  }

  let firstDate: string | null = null
  const inGamePurchases: Purchase[] = []
  for (const p of purchases) {
    if (!firstDate || p.date < firstDate) firstDate = p.date
    // Bought with a game currency: handled below, once the currency's average price is known.
    if (p.paidWith) {
      inGamePurchases.push(p)
      continue
    }
    const amounts = purchaseAmounts(game, p)
    add(totals, amounts)
    if (p.gift) giftCount++
    const split = splitSpend(game, [...p.lines.map((l) => l.grants), p.bonusGrants], amounts.spent)
    pullSpent += split.pulls
    for (const [id, v] of Object.entries(split.other)) otherSpent[id] = (otherSpent[id] ?? 0) + v
    if (split.pulls === 0 && !Object.keys(split.other).length) {
      // Only currencies with no pull value (HI3 B-Chip packs): what they cost, so spending
      // them in game can be priced.
      const all = p.lines.reduce((g, l) => addGrants(g, l.grants), p.bonusGrants)
      const side = Object.entries(all).filter(([id]) => sideIds.has(id))
      const n = side.reduce((s, [, v]) => s + v, 0)
      for (const [id, v] of side) if (n > 0) otherSpent[id] = (otherSpent[id] ?? 0) + (amounts.spent * v) / n
    }
    for (const g of [...p.lines.map((l) => l.grants), p.bonusGrants]) {
      for (const [id, n] of Object.entries(g)) if (sideIds.has(id)) otherCurrencies[id] = (otherCurrencies[id] ?? 0) + n
    }
    add(bucket(byChannel, channelKey(p)), amounts)
    // Purchases saved without a patch fall under the version live on their date.
    add(bucket(byPatch, p.patch || patchOn(VERSIONS[game.id], p.date) || '—'), amounts)
    add(bucket(byMonth, monthKey(p.date)), amounts)

    const lines = lineAmounts(game, p)
    p.lines.forEach((line, i) => {
      let ib = byItem.get(line.itemId)
      if (!ib) {
        // Group under the catalog name (items like banner bundles get a new name each time).
        const name = game.catalog.find((c) => c.id === line.itemId)?.name ?? line.name
        ib = { ...emptyBucket(), itemId: line.itemId, name, category: line.category, firstTimeCount: 0 }
        byItem.set(line.itemId, ib)
      }
      add(ib, lines[i], line.qty)
      if (line.firstTimeDouble) ib.firstTimeCount++
      add(bucket(byCategory, line.category), lines[i], line.qty)
    })
    // Bonus currency (web-shop bonuses) belongs to no item: count it under "other" currency only.
    const bonusOnly = amounts.currency - lines.reduce((s, l) => s + l.currency, 0)
    if (bonusOnly > 0) add(bucket(byCategory, 'other'), { spent: 0, list: 0, discount: 0, currency: bonusOnly }, 0)
  }

  // In-game spends cost no money of their own, but they move part of what the currency cost
  // to what it bought: e.g. B-Chips spent on a Crystal bundle count toward the cost per pull.
  const inGame = new Map<string, InGameSpend>()
  const paidFor = { ...otherSpent }
  // Currencies that can only be bought always get an entry, so the amount held shows.
  for (const c of game.currencies)
    if (c.purchaseOnly && otherCurrencies[c.id]) inGame.set(c.id, { currencyId: c.id, bought: otherCurrencies[c.id], spent: 0, estCost: 0, currency: 0, items: [] })
  for (const p of inGamePurchases) {
    const cur = p.paidWith!
    let g = inGame.get(cur)
    if (!g) {
      g = { currencyId: cur, bought: otherCurrencies[cur] ?? 0, spent: 0, estCost: 0, currency: 0, items: [] }
      inGame.set(cur, g)
    }
    const perUnit = g.bought > 0 ? (paidFor[cur] ?? 0) / g.bought : 0
    const estCost = p.paidAmount * perUnit
    const value = purchaseAmounts(game, p).currency
    g.spent += p.paidAmount
    g.estCost += estCost
    g.currency += value
    totals.currency += value
    const grants = [...p.lines.map((l) => l.grants), p.bonusGrants]
    const split = splitSpend(game, grants, estCost)
    pullSpent += split.pulls
    otherSpent[cur] = (otherSpent[cur] ?? 0) - split.pulls
    for (const [id, v] of Object.entries(split.other)) {
      otherSpent[id] = (otherSpent[id] ?? 0) + v
      otherSpent[cur] -= v
    }
    // Lines share the purchase by their in-game price.
    const lineTotal = p.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0)
    for (const l of p.lines) {
      const amount = l.unitPrice * l.qty
      let it = g.items.find((x) => x.itemId === l.itemId)
      if (!it) {
        const name = game.catalog.find((c) => c.id === l.itemId)?.name ?? l.name
        it = { itemId: l.itemId, name, category: l.category, count: 0, spent: 0, estCost: 0, currency: 0 }
        g.items.push(it)
      }
      const share = lineTotal > 0 ? amount / lineTotal : 1 / p.lines.length
      it.count += l.qty
      it.spent += p.paidAmount * share
      it.estCost += estCost * share
      it.currency += grantsValue(game, l.grants)
    }
  }

  const startDate = opts.startDate ?? firstDate
  const daysActive = startDate ? Math.max(1, daysBetween(startDate, opts.today) + 1) : 0
  const pulls = totals.currency / game.pullCost
  return {
    inGame: [...inGame.values()],
    totals: {
      ...totals,
      giftCount,
      pullSpent,
      otherCurrencies,
      otherSpent,
      discountRate: totals.list > 0 ? totals.discount / totals.list : 0,
      pulls,
      costPerPull: pulls > 0 ? pullSpent / pulls : 0,
      startDate,
      daysActive,
      spentPerDay: daysActive ? totals.spent / daysActive : 0,
      currencyPerDay: daysActive ? totals.currency / daysActive : 0,
    },
    byItem: [...byItem.values()],
    byCategory,
    byChannel,
    byPatch,
    byMonth,
  }
}

export interface SubscriptionStatus {
  lastDate: string | null
  /** Day the last stacked subscription runs out. */
  expiresOn: string | null
  daysLeft: number
}

/** Subscriptions stack: each purchase adds its duration after the previous one runs out. */
export function subscriptionStatus(
  purchases: Purchase[],
  items: CatalogItem[],
  today: string,
): SubscriptionStatus {
  const durations = new Map(items.filter((i) => i.durationDays).map((i) => [i.id, i.durationDays!]))
  const sorted = [...purchases].sort((a, b) => a.date.localeCompare(b.date))
  let expiresOn: string | null = null
  let lastDate: string | null = null
  for (const p of sorted) {
    for (const line of p.lines) {
      const days = durations.get(line.itemId)
      if (!days) continue
      lastDate = p.date
      for (let u = 0; u < line.qty; u++) {
        const start: string = expiresOn && expiresOn > p.date ? expiresOn : p.date
        expiresOn = addDays(start, days)
      }
    }
  }
  return { lastDate, expiresOn, daysLeft: expiresOn ? Math.max(0, daysBetween(today, expiresOn)) : 0 }
}

/** How urgent a monthly pass is: 'ok' with plenty left, 'low' from 5 days left, 'soon' from 3, 'out' from 1 (and once it ran out). */
export function passLevel(daysLeft: number): 'ok' | 'low' | 'soon' | 'out' {
  if (daysLeft <= 1) return 'out'
  if (daysLeft <= 3) return 'soon'
  return daysLeft <= 5 ? 'low' : 'ok'
}

/** "1 day left", "12 days left". */
export const daysLeftText = (n: number) => `${n} day${n === 1 ? '' : 's'} left`

/** The "pass ran out" notice only covers passes that ran out this recently: older ones were dropped on purpose. */
export const PASS_NOTICE_DAYS = 14

/** Whether to tell the user a pass ran out. `seen`: the expiry date of the last notice they closed. */
export function passNoticeDue(status: SubscriptionStatus, seen: string | null | undefined, today: string): boolean {
  const { expiresOn } = status
  if (!expiresOn || expiresOn > today || expiresOn === seen) return false
  return daysBetween(expiresOn, today) <= PASS_NOTICE_DAYS
}

export interface LastPurchase {
  date: string
  patch: string
  name: string
}

export function lastOfCategory(purchases: Purchase[], category: ItemCategory): LastPurchase | null {
  let best: LastPurchase | null = null
  for (const p of purchases) {
    const line = p.lines.find((l) => l.category === category)
    if (line && (!best || p.date > best.date)) best = { date: p.date, patch: p.patch, name: line.name }
  }
  return best
}

export interface DoubleStatus {
  item: CatalogItem
  /** Date the first-time double was used since the last reset, or null if still available. */
  usedOn: string | null
  /** The status comes from the user marking the tier by hand. */
  manual: boolean
}

/** A tier the user marked by hand as available or used. `at` is when (ISO timestamp). */
export interface DoubleOverride {
  available: boolean
  at: string
}

/**
 * Which top-up tiers still have their first-time double, counting only purchases since the
 * last reset. A tier marked by hand keeps that status until a double purchase dated after
 * the mark (or entered later the same day).
 */
export function doubleStatus(
  purchases: Purchase[],
  items: CatalogItem[],
  resetDate: string | null,
  overrides: Record<string, DoubleOverride> = {},
): DoubleStatus[] {
  return items
    .filter((i) => i.category === 'topup' && i.firstTimeGrants)
    .map((item) => {
      const o = overrides[item.id]
      const oDate = o ? isoToLocalDate(o.at) : null
      const mark = o && oDate && (!resetDate || oDate >= resetDate) ? o : null
      let usedOn: string | null = null
      for (const p of purchases) {
        if (resetDate && p.date < resetDate) continue
        if (mark && (p.date < oDate! || (p.date === oDate && p.updatedAt <= mark.at))) continue
        if (p.lines.some((l) => l.itemId === item.id && l.firstTimeDouble)) {
          if (!usedOn || p.date > usedOn) usedOn = p.date
        }
      }
      if (mark && !usedOn) return { item, usedOn: mark.available ? null : oDate, manual: true }
      return { item, usedOn, manual: false }
    })
}

/** Local YYYY-MM-DD for an ISO timestamp. */
function isoToLocalDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Patches used so far, most recent first, for the patch field's suggestions. */
export function recentPatches(purchases: Purchase[]): string[] {
  const latest = new Map<string, string>()
  for (const p of purchases) {
    if (!p.patch) continue
    const d = latest.get(p.patch)
    if (!d || p.date > d) latest.set(p.patch, p.date)
  }
  return [...latest.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([patch]) => patch)
}
