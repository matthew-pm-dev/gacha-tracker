import type { EventsConfig, EventSection } from '../games/events/types'
import { closes, eventSections, type EventMark, type ShownEvent } from './events'

// What the Overview says about a game's events: what still takes the user's time, most urgent first.
// The rules and why: "On the Overview" in docs/EVENTS.md.

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Rows on a card, not counting weekly and seasonal ones and folds, unless more than this are pressing. */
export const CARD_ROWS = 6
/** Ending this soon, an event is shown however full the card is. */
export const PRESSING_MS = 5 * DAY
/** Shops, web events and the like only show up this long before the end. */
export const LATE_MS = 3 * DAY
/** The warning on the spending cards. */
export const WARN_MS = 2 * DAY

/**
 * How a section counts: 'task' any time, 'bonus' any time and never cut off (easy to miss in game),
 * 'late' only near the end. Sections not listed (logins, spending) never show.
 */
const KINDS: Partial<Record<EventSection, 'task' | 'bonus' | 'late'>> = {
  limited: 'task',
  modes: 'task',
  endgame: 'task',
  resin: 'bonus',
  weekly: 'task',
  seasonal: 'task',
  minor: 'late',
  longterm: 'late',
  web: 'late',
}

/** An event's shop, whatever kind of event it belongs to, or one that restocks. Shops that sell for real money don't count. */
const isShop = (e: ShownEvent | undefined) => !!e && (!!e.shopOnly || (e.section === 'shops' && !!e.resets))
const kindOf = (e: ShownEvent) => (isShop(e) ? 'late' : e.lowPriority ? undefined : KINDS[e.section])

export type FoldId = 'endgame' | 'weekly' | 'seasonal'

/** Sections that share one row, which opens to show them, when at least this many are left as the cards load. */
const FOLDS: { id: FoldId; name: string; from: number }[] = [
  { id: 'endgame', name: 'End game', from: 4 },
  { id: 'weekly', name: 'Weeklies', from: 3 },
  { id: 'seasonal', name: 'Seasonal', from: 3 },
]

export interface CardRow {
  /** Short enough for a card, mostly. */
  name: string
  /** The whole name, for the tooltip. */
  full: string
  status: ShownEvent['status']
  /** When it closes; missing while that isn't known. */
  end?: string
  /** The event to mark; missing on a fold. */
  event?: ShownEvent
  /** A row that opens to show these. */
  fold?: { id: FoldId; rows: CardRow[] }
}

const MAX_NAME = 24
const prefix = (e: ShownEvent) => (e.shopOnly ? (e.shop!.name === 'Rewards' ? 'Rewards: ' : 'Shop: ') : '')

/** "Echoes of War: Season of Wariness" → "Echoes of War", when it's too long for a card. */
export function shortEventName(name: string, max = MAX_NAME): string {
  const colon = name.indexOf(': ')
  return name.length > max && colon > 0 ? name.slice(0, colon) : name
}

function toRows(events: ShownEvent[]): CardRow[] {
  const short = events.map((e) => prefix(e) + shortEventName(e.name, MAX_NAME - prefix(e).length))
  return events.map((e, i) => {
    const full = prefix(e) + e.name
    // Two that would look the same keep their whole names.
    return { name: short.filter((s) => s === short[i]).length > 1 ? full : short[i], full, status: e.status, end: closes(e), event: e }
  })
}

const timeLeft = (end: string | undefined, now: number) => (end ? Date.parse(end) - now : Infinity)

const soonest = (now: number) => (a: { end?: string }, b: { end?: string }) => timeLeft(a.end, now) - timeLeft(b.end, now) || 0

/** Everything a game still asks for, ending soonest first. */
export function openRows(cfg: EventsConfig, now: number, marks: EventMark[] = []): CardRow[] {
  const open = eventSections(cfg, now, marks)
    .flatMap((s) => s.events)
    .filter((e) => {
      const kind = kindOf(e)
      return !e.mark && e.status !== 'upcoming' && !!kind && (kind !== 'late' || timeLeft(closes(e), now) <= LATE_MS)
    })
  return toRows(open).sort(soonest(now))
}

const inFold = (r: CardRow, id: FoldId) => r.event?.section === id && !r.event.shopOnly

/** Which sections to fold. Decided once, when the cards load, so nothing jumps while events are being ticked off. */
export const foldsFor = (rows: CardRow[]): FoldId[] => FOLDS.filter((f) => rows.filter((r) => inFold(r, f.id)).length >= f.from).map((f) => f.id)

/** The rows with these sections folded, for as long as anything is left in them. */
export function foldRows(rows: CardRow[], ids: FoldId[], now: number): CardRow[] {
  const folds = FOLDS.filter((f) => ids.includes(f.id)).flatMap((f): CardRow[] => {
    const inside = rows.filter((r) => inFold(r, f.id))
    return inside.length ? [{ name: `${f.name} (${inside.length} left)`, full: f.name, status: inside[0].status, end: inside[0].end, fold: { id: f.id, rows: inside } }] : []
  })
  return [...rows.filter((r) => !ids.some((id) => inFold(r, id))), ...folds].sort(soonest(now))
}

/** The rows that go on a card, and how many are left off. */
export function cardRows(rows: CardRow[], now: number): { rows: CardRow[]; more: number } {
  const extra = (r: CardRow) => !!r.fold || inFold(r, 'weekly') || inFold(r, 'seasonal')
  const must = (r: CardRow) => extra(r) || timeLeft(r.end, now) < PRESSING_MS || r.event?.section === 'resin'
  let room = CARD_ROWS - rows.filter((r) => must(r) && !extra(r)).length
  const shown = rows.filter((r) => must(r) || room-- > 0)
  return { rows: shown, more: rows.length - shown.length }
}

const isLimited = (r: CardRow) => !r.event?.shopOnly && (r.event?.section === 'limited' || r.event?.section === 'modes')

const PARTS = ['events', 'endgame', 'weekly', 'seasonal', 'other', 'shops'] as const
type Part = (typeof PARTS)[number]

function partOf(r: CardRow): Part {
  if (r.fold) return r.fold.id
  if (isShop(r.event)) return 'shops'
  if (isLimited(r)) return 'events'
  const section = r.event?.section
  return section === 'endgame' || section === 'weekly' || section === 'seasonal' ? section : 'other'
}

/** A card's rows in its parts, in order; 'other' has bonuses, web events and the like. Empty parts are left out. */
export const cardParts = (rows: CardRow[]): { id: Part; rows: CardRow[] }[] =>
  PARTS.map((id) => ({ id, rows: rows.filter((r) => partOf(r) === id) })).filter((p) => p.rows.length)

/** What's coming up, for a card with nothing left to do. Events without a date go last. */
export function upcomingRows(cfg: EventsConfig, now: number, marks: EventMark[] = [], max = 3): CardRow[] {
  const starts = (e: ShownEvent) => (e.startUnknown ? Infinity : Date.parse(e.start))
  const events = eventSections(cfg, now, marks)
    .flatMap((s) => s.events)
    .filter((e) => e.status === 'upcoming' && !e.mark && kindOf(e))
    .sort((a, b) => (starts(a) === starts(b) ? 0 : starts(a) - starts(b)))
  return toRows(events.slice(0, max))
}

/** The warning on the spending cards: limited events and shops about to close. */
export const endingRows = (rows: CardRow[], now: number) =>
  rows.filter((r) => (r.event?.shopOnly || isLimited(r)) && timeLeft(r.end, now) < WARN_MS)

export interface UrgentLine<G> {
  game: G
  rows: CardRow[]
  end: string
}

/**
 * The next limited events to end across all games; the rest is only on the cards. A game's events that end
 * within an hour of each other share a line, or the end of one patch would fill the list.
 */
export function urgentLines<G>(games: { game: G; rows: CardRow[] }[], max = Infinity): UrgentLine<G>[] {
  const lines: UrgentLine<G>[] = []
  for (const { game, rows } of games) {
    let line: UrgentLine<G> | undefined
    for (const row of rows) {
      if (!isLimited(row) || !row.end) continue
      if (line && Date.parse(row.end) - Date.parse(line.end) <= HOUR) line.rows.push(row)
      else lines.push((line = { game, rows: [row], end: row.end }))
    }
  }
  return lines.sort((a, b) => Date.parse(a.end) - Date.parse(b.end)).slice(0, max)
}

/** The games in the user's order; any that aren't in it yet follow in their usual order. */
export function inOrder<T extends { id: string }>(games: T[], order: string[]): T[] {
  const place = (g: T) => (order.includes(g.id) ? order.indexOf(g.id) : order.length)
  return [...games].sort((a, b) => place(a) - place(b))
}

/**
 * How many cards go in a row, when up to `fit` have room: no more rows than needed, and the cards spread evenly
 * over them. Four with room for three are 2 + 2, not 3 + 1.
 */
export function cardsPerRow(count: number, fit: number): number {
  if (count < 1) return 1
  return Math.ceil(count / Math.ceil(count / fit))
}
