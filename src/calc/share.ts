// Shareable snapshot of a game's spend summary. The numbers are packed into the link
// itself (after the #, which browsers don't send to the server), so a friend can view
// them without the sender's data and without anything being uploaded.

import type { GameId, ItemCategory } from '../games/types'
import { convert, HOME_CURRENCY, type CurrencyCode } from '../lib/money'
import { comparePatch, type VersionList } from './patches'
import type { Bucket, Summary } from './summary'

/** count, spent, list, discount, currency (money in home-currency cents). */
export type BucketTuple = [number, number, number, number, number]

export interface ShareSections {
  items: boolean
  channels: boolean
  patches: boolean
  months: boolean
}

export const ALL_SECTIONS: ShareSections = { items: true, channels: true, patches: true, months: true }

export interface SharedSummary {
  v: 1
  game: GameId
  /** Date the snapshot was taken. */
  taken: string
  totals: {
    b: BucketTuple
    gifts: number
    pulls: number
    pullSpent: number
    start: string | null
    days: number
    perDay: number
    currencyPerDay: number
    /** Side currencies (value 0, e.g. Arsenal Tickets): [amount, spent]. */
    other: Record<string, [number, number]>
  }
  /** Category subtotals: [category, ...bucket]. Sent with items. */
  cats?: [ItemCategory, ...BucketTuple][]
  /** [name, category, first-time doubles, ...bucket], biggest spend first. */
  items?: [string, ItemCategory, number, ...BucketTuple][]
  /** [channel name, ...bucket], biggest spend first. */
  channels?: [string, ...BucketTuple][]
  /** [patch, ...bucket], newest first. */
  patches?: [string, ...BucketTuple][]
  /** [YYYY-MM, ...bucket], newest first. */
  months?: [string, ...BucketTuple][]
  /**
   * Bought in game with a game currency (HI3 B-Chips): per currency id, totals
   * [bought, spent, est. cost, primary currency gained] and items
   * [name, category, count, spent, est. cost, primary currency]. Sent with items.
   */
  ingame?: Record<string, { t: [number, number, number, number]; items: [string, ItemCategory, number, number, number, number][] }>
}

export const tuple = (b: Bucket): BucketTuple => [b.count, b.spent, b.list, b.discount, b.currency]
export const bucket = (t: readonly number[]): Bucket => ({ count: t[0], spent: t[1], list: t[2], discount: t[3], currency: t[4] })

export function buildShare(
  game: { id: GameId },
  s: Summary,
  opts: { taken: string; sections: ShareSections; channelName: (key: string) => string; versions?: VersionList },
): SharedSummary {
  const t = s.totals
  const other: Record<string, [number, number]> = {}
  for (const [id, n] of Object.entries(t.otherCurrencies)) other[id] = [n, t.otherSpent[id] ?? 0]
  const out: SharedSummary = {
    v: 1,
    game: game.id,
    taken: opts.taken,
    totals: {
      b: tuple(t),
      gifts: t.giftCount,
      pulls: t.pulls,
      pullSpent: t.pullSpent,
      start: t.startDate,
      days: t.daysActive,
      perDay: Math.round(t.spentPerDay),
      currencyPerDay: Math.round(t.currencyPerDay),
      other,
    },
  }
  const { sections } = opts
  if (sections.items) {
    out.cats = [...s.byCategory.entries()].map(([c, b]) => [c, ...tuple(b)])
    out.items = [...s.byItem]
      .sort((a, b) => b.spent - a.spent)
      .map((i) => [i.name, i.category, i.firstTimeCount, ...tuple(i)])
    if (s.inGame.length) {
      out.ingame = {}
      for (const g of s.inGame) {
        out.ingame[g.currencyId] = {
          t: [g.bought, g.spent, Math.round(g.estCost), g.currency],
          items: [...g.items]
            .sort((a, b) => b.spent - a.spent)
            .map((i) => [i.name, i.category, i.count, Math.round(i.spent), Math.round(i.estCost), i.currency]),
        }
      }
    }
  }
  if (sections.channels) {
    out.channels = [...s.byChannel.entries()]
      .sort((a, b) => b[1].spent - a[1].spent)
      .map(([k, b]) => [opts.channelName(k), ...tuple(b)])
  }
  if (sections.patches) {
    out.patches = [...s.byPatch.entries()]
      .sort((a, b) => comparePatch(opts.versions, a[0], b[0]))
      .map(([p, b]) => [p, ...tuple(b)])
  }
  if (sections.months) {
    out.months = [...s.byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([m, b]) => [m, ...tuple(b)])
  }
  return out
}

/** Snapshot of the Overview: all-games totals and each game's money figures (no player status). */
export interface SharedOverview {
  v: 1
  kind: 'overview'
  taken: string
  /** Spent and saved across all games (cents). */
  spent: number
  saved: number
  /** All-games per day: [cents a day, days, start date]. */
  perDay: [number, number, string]
  /** Recent rate: [cents a day, window days, spent in the window]. */
  rate: [number, number, number]
  /** Games with purchases: [game, spent, cents a day, days, primary currency bought, pulls]. */
  games: [GameId, number, number, number, number, number][]
  /**
   * Money shown in this currency instead of the home currency, converted at one rate:
   * [currency, rate from the home currency, date of the rate]. Missing = home currency.
   */
  fx?: [CurrencyCode, number, string]
}

/**
 * The Overview with every money figure converted from the home currency at one rate (to see
 * or share totals in USD or yen). Days, currency and pulls don't change.
 */
export function convertOverview(data: SharedOverview, to: CurrencyCode, rate: number, rateDate: string): SharedOverview {
  if (to === HOME_CURRENCY) return data
  const m = (n: number) => convert(n, HOME_CURRENCY, to, rate)
  return {
    ...data,
    fx: [to, rate, rateDate],
    spent: m(data.spent),
    saved: m(data.saved),
    perDay: [m(data.perDay[0]), data.perDay[1], data.perDay[2]],
    rate: [m(data.rate[0]), data.rate[1], m(data.rate[2])],
    games: data.games.map(([id, spent, perDay, days, currency, pulls]) => [id, m(spent), m(perDay), days, currency, pulls]),
  }
}

export type SharedData = SharedSummary | SharedOverview

export const isOverview = (d: SharedData): d is SharedOverview => (d as SharedOverview).kind === 'overview'

// ---- Packing into the link: JSON, compressed, then URL-safe base64 ----

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

export async function encodeShare(data: SharedData): Promise<string> {
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('deflate-raw'))
  let bin = ''
  for (const b of packed) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Throws if the link is damaged or not a snapshot. */
export async function decodeShare(code: string): Promise<SharedData> {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  const json = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')))
  const data = JSON.parse(json) as SharedData
  if (data?.v !== 1) throw new Error('Not a snapshot')
  if (isOverview(data) ? !Array.isArray(data.games) : !data.game || !data.totals) throw new Error('Not a snapshot')
  return data
}
