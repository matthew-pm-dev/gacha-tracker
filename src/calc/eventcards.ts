import type { EventsConfig, EventSection } from '../games/events/types'
import { livePatch } from './customevents'
import { closes, eventSections, isPinned, parentOf, type EventMark, type ShownEvent } from './events'
import type { VersionList } from './patches'

// What the Overview says about a game's events: what still takes the user's time, most urgent first.
// The rules and why: "On the Overview" in docs/EVENTS.md.

const HOUR = 3_600_000
const DAY = 24 * HOUR
/**
 * How many rows a card aims for, a fold being one. Two rows of cards this long fit without scrolling in a
 * browser with tabs, address and bookmarks bars on a 2560×1440 screen.
 */
export const CARD_ROWS = 12
/** What the user can choose from. */
export const CARD_SIZES = [4, 6, 8, 10, 12, 15, 20, 30]
export interface CardSize {
  rows: number
  /** Never longer, except for pinned events, the main story and stamina bonuses. Otherwise it's a target, and what matters goes past it. */
  fixed: boolean
}
/** Ending this soon, an event is shown however full the card is. */
export const PRESSING_MS = 7 * DAY
/** Shops, web events and the like only show up this long before the end. */
export const LATE_MS = 3 * DAY
/** The warning on the spending cards. */
export const WARN_MS = 2 * DAY

/**
 * How a section counts: 'task' any time, 'bonus' any time and never cut off (easy to miss in game),
 * 'late' only near the end, 'patch' from the start of the patch it ends in. Sections not listed (logins, spending) never show.
 */
type Kind = 'task' | 'bonus' | 'late' | 'patch'
const KINDS: Partial<Record<EventSection, Kind>> = {
  story: 'bonus',
  limited: 'task',
  modes: 'task',
  endgame: 'task',
  resin: 'bonus',
  weekly: 'task',
  seasonal: 'task',
  minor: 'late',
  longterm: 'patch',
  web: 'late',
}

/** An event's shop, whatever kind of event it belongs to, or one that restocks. Shops that sell for real money don't count. */
const isShop = (e: ShownEvent | undefined) => !!e && (!!e.shopOnly || (e.section === 'shops' && !!e.resets))
function kindOf(e: ShownEvent, inSection: ShownEvent[]): Kind | undefined {
  if (isPinned(e)) return 'bonus'
  if (e.custom) {
    if (e.custom.overview !== 'event') return undefined
    // Like its event, which can be done already: the entry has its own Done. Ignoring the event covers it, though.
    const parent = parentOf(e, inSection)
    if (parent?.mark === 'ignored' || parent?.mark === 'always') return undefined
    if (isPinned(parent)) return 'bonus'
    if (parent?.lowPriority) return undefined
    return e.section === 'shops' ? (parent?.resets ? 'late' : undefined) : KINDS[e.section]
  }
  return isShop(e) ? 'late' : e.lowPriority ? undefined : KINDS[e.section]
}

export type FoldId = 'endgame' | 'weekly' | 'seasonal'

/** Sections that can share one row, which opens to show them, when a card is too full and at least this many are left. */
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
  /** The event this one is part of. */
  parent?: ShownEvent
  /** Rows of the user's entries that are part of this event, shown under it. */
  subs?: CardRow[]
  /** Only there for the rows under it: the event is done, or not on the Overview by itself. It doesn't count. */
  context?: 'done' | 'other'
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

function toRows(items: { event: ShownEvent; parent?: ShownEvent }[]): CardRow[] {
  const events = items.map((i) => i.event)
  const short = events.map((e) => prefix(e) + (e.cardName ?? shortEventName(e.name, MAX_NAME - prefix(e).length)))
  return events.map((e, i) => {
    const { parent } = items[i]
    // By itself, the name of a part doesn't always say what it's about.
    const full = prefix(e) + (e.cardName ?? e.name) + (parent ? ` (${parent.name})` : '')
    // Two that would look the same keep their whole names.
    return { name: short.filter((s) => s === short[i]).length > 1 ? prefix(e) + e.name : short[i], full, status: e.status, end: closes(e), event: e, ...(parent && { parent }) }
  })
}

const timeLeft = (end: string | undefined, now: number) => (end ? Date.parse(end) - now : Infinity)

/** Running, and over before the same time next week: what has to be done before a weekly reset. Not once it has a warning color. */
export const endsThisWeek = (r: Pick<CardRow, 'status' | 'end'>, now: number) => r.status === 'live' && timeLeft(r.end, now) < PRESSING_MS

/** How long something that started over is new. */
export const NEW_MS = DAY

/** A round the user has pointed at: its "New" tag is gone. */
export interface SeenRound {
  name: string
  start: string
}

/**
 * Content that started over in the last 24 hours, if its rounds are longer than a week. With that much time left
 * nothing else would draw attention to it. Weekly resets are left out: everyone knows when those are.
 */
export function justReset(e: ShownEvent | undefined, now: number): boolean {
  if (!e || e.status === 'upcoming' || e.shopOnly) return false
  const startsOver = !!e.resets || (!e.custom && (e.section === 'endgame' || e.section === 'seasonal'))
  const age = now - Date.parse(e.start)
  return startsOver && age >= 0 && age < NEW_MS && (!e.end || Date.parse(e.end) - Date.parse(e.start) > 7 * DAY)
}

const seenId = (e: ShownEvent) => e.custom?.id ?? e.name
// Within a day: a corrected start is still the same round.
const isSeen = (e: ShownEvent, seen: SeenRound[]) => seen.some((s) => s.name === seenId(e) && Math.abs(Date.parse(s.start) - Date.parse(e.start)) < DAY)

/** Whether a row gets the "New" tag; a fold does if anything in it would. */
export const isNew = (r: CardRow, now: number, seen: SeenRound[]) => eventsIn(r).some((x) => justReset(x.event, now) && !isSeen(x.event!, seen))

/** The rounds seen after the user points at one. Those that aren't new anymore are dropped. */
export const markSeen = (seen: SeenRound[], e: ShownEvent, now: number): SeenRound[] => [
  ...seen.filter((s) => now - Date.parse(s.start) < 2 * NEW_MS && s.name !== seenId(e)),
  { name: seenId(e), start: e.start },
]

const soonest = (now: number) => (a: { end?: string }, b: { end?: string }) => timeLeft(a.end, now) - timeLeft(b.end, now) || 0

/** Everything a game still asks for, ending soonest first. Without `versions`, long-term bonuses only show near their end. */
export function openRows(cfg: EventsConfig, now: number, marks: EventMark[] = [], versions?: VersionList): CardRow[] {
  const patchEnd = livePatch({ cfg, versions }, now)?.end
  // A day of room: what ends with the patch doesn't always end at the same minute.
  const patchLeft = patchEnd ? timeLeft(patchEnd, now) + DAY : 0
  const inTime = (kind: Kind, e: ShownEvent) => kind === 'task' || kind === 'bonus' || timeLeft(closes(e), now) <= (kind === 'patch' ? Math.max(patchLeft, LATE_MS) : LATE_MS)
  const open = eventSections(cfg, now, marks)
    .flatMap((s) =>
      s.events.filter((e) => {
        const kind = kindOf(e, s.events)
        return !e.mark && (e.status !== 'upcoming' || isPinned(e)) && !!kind && inTime(kind, e)
      }).map((event) => ({ event, parent: parentOf(event, s.events) })),
    )
  return toRows(open).sort(soonest(now))
}

/**
 * The rows with the user's entries under the event they're part of. An event that has none of its own to show
 * comes along if one of its parts does, so it's clear what the part is about.
 */
export function groupRows(rows: CardRow[], now: number): CardRow[] {
  const isParent = (r: CardRow, parent: ShownEvent) => !r.parent && !r.event?.shopOnly && r.event?.name === parent.name && r.event.start === parent.start && r.event.section === parent.section
  const groups: CardRow[] = rows.filter((r) => !r.parent)
  for (const sub of rows) {
    const { parent } = sub
    if (!parent) continue
    const at = groups.findIndex((r) => isParent(r, parent))
    if (at >= 0) groups[at] = { ...groups[at], subs: [...(groups[at].subs ?? []), sub] }
    else {
      const context = parent.mark === 'done' ? 'done' : 'other'
      groups.push({ name: parent.cardName ?? shortEventName(parent.name), full: parent.cardName ?? parent.name, status: parent.status, end: parent.end, event: parent, context, subs: [sub] })
    }
  }
  return groups.sort(firstEnd(now))
}

/** What a row has left to do: itself, unless it's only there for context, and the rows under it. */
const inside = (r: CardRow): CardRow[] => [...(r.context ? [] : [r]), ...(r.subs ?? [])]
/** The same, with a fold's own rows. */
const eventsIn = (r: CardRow): CardRow[] => (r.fold ? r.fold.rows.flatMap(inside) : inside(r))
const endOf = (r: CardRow, now: number) => Math.min(...inside(r).map((x) => timeLeft(x.end, now)))
const firstEnd = (now: number) => (a: CardRow, b: CardRow) => endOf(a, now) - endOf(b, now) || 0
const hasPin = (r: CardRow) => inside(r).some((x) => isPinned(x.event))
/** The main story, which is always on the card, like pinned events. */
export const isStory = (r: CardRow) => r.event?.section === 'story' && !r.event.shopOnly
const isLongTerm = (r: CardRow) => r.event?.section === 'longterm' && !r.event.shopOnly
/** Long-term bonuses are the first to go when a card is full, until their last 7 days. */
const goesFirst = (r: CardRow, now: number) => isLongTerm(r) && !hasPin(r) && endOf(r, now) >= PRESSING_MS
const countRows = (rows: CardRow[]) => rows.reduce((n, r) => n + inside(r).length, 0)

/** Pinned events stay out of folds: they're meant to be seen. */
const inFold = (r: CardRow, id: FoldId) => r.event?.section === id && !r.event.shopOnly && !hasPin(r)

/**
 * Which sections to fold: none while everything fits, then one at a time until it does, the one with the most time
 * left first. Long-term bonuses don't count: they go under "+N more" before anything is folded for them.
 * Decided once, when the cards load, so nothing jumps while events are being ticked off.
 */
export function foldsFor(groups: CardRow[], now: number, max = CARD_ROWS): FoldId[] {
  let length = countRows(groups.filter((r) => !goesFirst(r, now)))
  const folds: FoldId[] = []
  const sections = FOLDS.map((f) => {
    const rows = groups.filter((r) => inFold(r, f.id))
    return { ...f, count: countRows(rows), left: Math.min(...rows.map((r) => endOf(r, now))) }
  }).filter((f) => f.count >= f.from)
  for (const f of sections.sort((a, b) => (a.left === b.left ? 0 : b.left - a.left))) {
    if (length <= max) break
    folds.push(f.id)
    length -= f.count - 1
  }
  return folds
}

/** The rows with these sections folded, for as long as anything is left in them. */
export function foldRows(groups: CardRow[], ids: FoldId[], now: number): CardRow[] {
  const folds = FOLDS.filter((f) => ids.includes(f.id)).flatMap((f): CardRow[] => {
    const rows = groups.filter((r) => inFold(r, f.id))
    if (!rows.length) return []
    const first = rows.flatMap(inside).sort(soonest(now))[0]
    return [{ name: `${f.name} (${countRows(rows)} left)`, full: f.name, status: first.status, end: first.end, fold: { id: f.id, rows } }]
  })
  return [...groups.filter((r) => !ids.some((id) => inFold(r, id))), ...folds].sort(firstEnd(now))
}

/** The rows that go on a card, how many events are left off, and how many of those are ending soon. */
export function cardRows(groups: CardRow[], now: number, size: CardSize = { rows: CARD_ROWS, fixed: false }): { rows: CardRow[]; more: number; moreSoon: number } {
  // Stamina bonuses are for using every day, not for finishing before they end, so they show from the first day on.
  // With a target, folds are always there too: they're one short row.
  // What just started over is there for its first day, seen or not: pointing at a row must not make it go away.
  const fresh = (r: CardRow) => eventsIn(r).some((x) => justReset(x.event, now))
  const must = (r: CardRow) => hasPin(r) || isStory(r) || r.event?.section === 'resin' || (!size.fixed && (!!r.fold || fresh(r) || endOf(r, now) < PRESSING_MS))
  const length = (r: CardRow) => inside(r).length
  let room = size.rows - groups.filter(must).reduce((n, r) => n + length(r), 0)
  const fits = (r: CardRow) => {
    if (must(r)) return true
    if (length(r) > room) return false
    room -= length(r)
    return true
  }
  // In their last 7 days, long-term bonuses get a place before anything else: it's the last chance after a long time.
  // With a fixed size, new rounds come right after what ends within 7 days.
  const place = (r: CardRow) => (goesFirst(r, now) ? 4 : isLongTerm(r) ? 0 : endOf(r, now) < PRESSING_MS ? 1 : fresh(r) ? 2 : 3)
  const kept = new Set([...groups].sort((a, b) => place(a) - place(b)).filter(fits))
  const shown = groups.filter((r) => kept.has(r))
  const left = groups.filter((r) => !shown.includes(r)).flatMap(eventsIn)
  return { rows: shown, more: left.length, moreSoon: left.filter((r) => timeLeft(r.end, now) < PRESSING_MS).length }
}

const isLimited = (r: CardRow) => !r.event?.shopOnly && (r.event?.section === 'limited' || r.event?.section === 'modes' || (r.event?.section === 'story' && !r.event.stays))

const PARTS = ['story', 'events', 'custom', 'endgame', 'weekly', 'seasonal', 'other', 'shops'] as const
type Part = (typeof PARTS)[number]

/** In the line above each part, so they're kept short. */
export const PART_NAMES: Record<Part, string> = {
  story: 'Story',
  events: 'Events',
  custom: 'Custom',
  endgame: 'End game',
  weekly: 'Weekly',
  seasonal: 'Seasonal',
  other: 'Extras',
  shops: 'Shops',
}

function partOf(r: CardRow): Part {
  if (r.fold) return r.fold.id
  if (isShop(r.event) || r.event?.section === 'shops') return 'shops'
  if (isStory(r)) return 'story'
  if (isLimited(r)) return 'events'
  const section = r.event?.section
  return section === 'custom' || section === 'endgame' || section === 'weekly' || section === 'seasonal' ? section : 'other'
}

/** A card's rows in its parts, in order; 'other' has bonuses, web events and the like. Empty parts are left out. */
export const cardParts = (rows: CardRow[]): { id: Part; rows: CardRow[] }[] =>
  PARTS.map((id) => ({ id, rows: rows.filter((r) => partOf(r) === id) })).filter((p) => p.rows.length)

/** What's coming up, for a card with nothing left to do. Events without a date go last. */
export function upcomingRows(cfg: EventsConfig, now: number, marks: EventMark[] = [], max = 3): CardRow[] {
  const starts = (e: ShownEvent) => (e.startUnknown ? Infinity : Date.parse(e.start))
  const events = eventSections(cfg, now, marks)
    .flatMap((s) => s.events.filter((e) => e.status === 'upcoming' && !e.mark && kindOf(e, s.events)).map((event) => ({ event, parent: parentOf(event, s.events) })))
    .sort(({ event: a }, { event: b }) => (starts(a) === starts(b) ? 0 : starts(a) - starts(b)))
  return toRows(events.slice(0, max))
}

/** The warning on the spending cards: limited events and shops about to close. */
export const endingRows = (rows: CardRow[], now: number) =>
  rows.filter((r) => r.status !== 'upcoming' && (r.event?.shopOnly || isLimited(r)) && timeLeft(r.end, now) < WARN_MS)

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
      if (!isLimited(row) || !row.end || row.status === 'upcoming') continue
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

/** The order after a card trades places with the one at `to`. */
export function swapPlaces(ids: string[], id: string, to: number): string[] {
  const other = ids[to]
  return ids.map((x) => (x === id ? other : x === other ? id : x))
}
