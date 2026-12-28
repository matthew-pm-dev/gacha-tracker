import type { CycleReset, EventSection, EventsConfig, GameEvent, ListedEvent, TaskPart, TaskProgress, WeeklyRounds } from '../games/events/types'

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** "Ending soon" from this long before the end. */
export const SOON_MS = 3 * DAY
/** The last warning. */
export const LAST_MS = DAY

export type EventStatus = 'upcoming' | 'live' | 'soon' | 'last' | 'over'

export function eventStatus(event: Pick<GameEvent, 'start' | 'end' | 'startUnknown'> & Pick<WeeklyRounds, 'warn'>, now: number): EventStatus {
  if (now < Date.parse(event.start)) return 'upcoming'
  if (event.startUnknown) return event.end && now >= Date.parse(event.end) ? 'over' : 'upcoming'
  if (!event.end) return 'live'
  const left = Date.parse(event.end) - now
  return left <= 0 ? 'over' : left <= (event.warn ? event.warn.last * HOUR : LAST_MS) ? 'last' : left <= (event.warn ? event.warn.soon * HOUR : SOON_MS) ? 'soon' : 'live'
}

/** The running season of a mode that starts over on `day` of each month, at `hour` on the server's clock. */
export function currentSeason(day: number, hour: number, serverOffset: number, now: number): { start: string; end: string } {
  const at = (month: number) => Date.UTC(server.getUTCFullYear(), month, day, hour) - serverOffset * HOUR
  const server = new Date(now + serverOffset * HOUR)
  const month = server.getUTCMonth()
  const first = at(month) <= now ? month : month - 1
  return { start: new Date(at(first)).toISOString(), end: new Date(at(first + 1)).toISOString() }
}

/** The running round of something that starts over every so many days, or null outside its period. */
export function currentRound(cycle: Pick<CycleReset, 'days' | 'from' | 'within' | 'moved'>, now: number): { start: string; end: string; resets: boolean } | null {
  const { from, days, within } = cycle
  if ((within?.start && now < Date.parse(within.start)) || (within?.end && now >= Date.parse(within.end))) return null
  const length = days * DAY
  const reset = (round: number) => {
    const due = Date.parse(from) + round * length
    const move = cycle.moved?.find((m) => Date.parse(m.from) === due)
    return move ? Date.parse(move.to) : due
  }
  let round = Math.floor((now - Date.parse(from)) / length)
  if (now < reset(round)) round--
  else if (now >= reset(round + 1)) round++
  const start = reset(round)
  const end = reset(round + 1)
  const last = within?.end
  const cut = !!last && Date.parse(last) <= end
  return { start: new Date(start).toISOString(), end: cut ? last : new Date(end).toISOString(), resets: !cut }
}

/** The round that's open, or the next one while it's closed. */
export function weeklyRound(rounds: WeeklyRounds['rounds'], now: number): { start: string; end: string } {
  const next = rounds.map((r) => {
    const later = (Math.floor((now - Date.parse(r.closes)) / (7 * DAY)) + 1) * 7 * DAY
    return { start: Date.parse(r.opens) + later, end: Date.parse(r.closes) + later }
  })
  const first = next.reduce((a, b) => (b.end < a.end ? b : a))
  return { start: new Date(first.start).toISOString(), end: new Date(first.end).toISOString() }
}

/** What the user said about an event. */
export interface EventMark {
  /** For the user's own entries, which go by this instead of the name: renaming one keeps its mark. */
  id?: string
  /** The event's name; for `always`, its series. */
  name: string
  start: string
  mark: 'done' | 'ignored'
  /** Counts for every later run or reset too, not just this one. */
  always?: boolean
  /** About the event's shop, which is marked by itself: being done with the event doesn't mean being done buying. */
  shop?: boolean
}

// A corrected start date shouldn't lose the mark, but the next run of a returning event is a new one.
const SAME_RUN_MS = 7 * DAY
const KEEP_MARKS_MS = 365 * DAY

/** `round`: its next run can be days away, so a mark is only for the exact same start. */
type Marked = Pick<GameEvent, 'name' | 'start' | 'end' | 'series' | 'custom'> & { round?: boolean; shopOnly?: boolean }

/** The user's own entries can repeat as often as daily, so half a round decides whether it's the same one. */
const customRunMs = (e: Marked) => (e.end ? Math.min(SAME_RUN_MS, (Date.parse(e.end) - Date.parse(e.start)) / 2) : SAME_RUN_MS)

/** Ignoring an event covers its shop; marking it done doesn't. */
const matches = (m: EventMark, e: Marked) =>
  m.id || e.custom
    ? !!e.custom && m.id === e.custom.id && Math.abs(Date.parse(m.start) - Date.parse(e.start)) < customRunMs(e)
    : m.always
    ? m.name === (e.series ?? e.name)
    : m.name === e.name &&
      Math.abs(Date.parse(m.start) - Date.parse(e.start)) < (e.round ? 1 : SAME_RUN_MS) &&
      (!!m.shop === !!e.shopOnly || (!!e.shopOnly && m.mark === 'ignored'))

/** What the user can say: done, ignored this time, or ignored from now on. */
export type MarkChoice = EventMark['mark'] | 'always'

/** What was said about an event. "Always" wins over a mark on one of the series' other events. */
export function markOf(marks: EventMark[], e: Marked): MarkChoice | undefined {
  const own = marks.filter((m) => matches(m, e))
  return own.some((m) => m.always) ? 'always' : own[0]?.mark
}

/** The marks after the user marks an event, or clears its mark (null). Marks of long-gone events are dropped. */
export function markEvent(marks: EventMark[], event: Marked, mark: MarkChoice | null, now: number): EventMark[] {
  const kept = marks.filter((m) => !matches(m, event) && (m.always || now - Date.parse(m.start) < KEEP_MARKS_MS))
  if (!mark) return kept
  return [...kept, mark === 'always' ? { name: event.series ?? event.name, start: event.start, mark: 'ignored', always: true } : { ...(event.custom && { id: event.custom.id }), name: event.name, start: event.start, mark, ...(event.shopOnly && { shop: true }) }]
}

/** What pinning an event goes by: every later run too. A series can have a row in several sections. */
export const pinKey = (e: Pick<GameEvent, 'name' | 'section' | 'series'>) => `${e.section} ${e.series ?? e.name}`

/** The game's events with the user's pins on them. */
export function withPins(cfg: EventsConfig, pins: string[]): EventsConfig {
  if (!pins.length) return cfg
  const pin = <T extends { name: string; section?: EventSection; series?: string }>(e: T) => (pins.includes(pinKey({ ...e, section: e.section ?? 'endgame' })) ? { ...e, pinned: true } : e)
  return { ...cfg, list: cfg.list.map(pin), resets: cfg.resets.map(pin) }
}

/** On the Overview whatever the rules there say. A shop left over from a pinned event goes by the usual rules. */
export const isPinned = (e: ShownEvent | undefined) => !!e && !e.shopOnly && (!!e.pinned || e.custom?.overview === true || !!e.own?.overview)

/** The phase the user is on in each event that has them, by event name. */
export type EventPhases = Record<string, { start: string; phase: number }>

/** The user's phase in this run of the event; a new season starts at 1. */
export function phaseOf(phases: EventPhases, e: Marked): number {
  const saved = phases[e.name]
  return saved && Math.abs(Date.parse(saved.start) - Date.parse(e.start)) < SAME_RUN_MS ? saved.phase : 1
}

/**
 * Which task the user is on in the week starting at `week`, or null when none is left. The marks are the count:
 * every week marked done is one task. Before the first mark, the user is taken to have kept up. After it, a week
 * that wasn't marked done leaves them a task behind, so the tasks can go on after the last one has opened.
 */
export function taskProgress(name: string, parts: TaskPart[], week: string, marks: EventMark[]): TaskProgress | null {
  const now = Date.parse(week)
  /** Tasks that opened in the weeks before this one, for someone who keeps up. */
  const opened = (at: number) => parts.reduce((n, p) => n + Math.max(0, Math.min(p.tasks, Math.round((at - Date.parse(p.from)) / (7 * DAY)))), 0)
  const own = marks.filter((m) => m.name === name && !m.id && !m.always && !m.shop).map((m) => ({ at: Date.parse(m.start), done: m.mark === 'done' }))
  const before = own.filter((m) => m.at < now)
  const done = before.length ? opened(Math.min(...before.map((m) => m.at))) + before.filter((m) => m.done).length : opened(now)
  let first = 0
  for (const p of parts) {
    if (Date.parse(p.from) > now) return null
    if (done < first + p.tasks) {
      const task = done - first + 1
      return { part: p.name, tasks: p.tasks, task, done: own.some((m) => m.at === now && m.done) ? task : task - 1 }
    }
    first += p.tasks
  }
  return null
}

export interface ShownEvent extends ListedEvent {
  status: Exclude<EventStatus, 'over'>
  mark?: MarkChoice
  /** This is about the event's shop, still open: the event is over, or marked done and listed by itself too. */
  shopOnly?: boolean
}

/** When there's nothing left to do: the event's end, or its shop's once the event is over or done. */
export const closes = (e: ShownEvent) => (e.shopOnly ? e.shop!.end : e.end)

/**
 * Every section with its events: running ones first (ending soonest on top), then upcoming ones by
 * start. Events with an `order` go by that first. Marking one done or ignored doesn't move it.
 * A shop that outlasts its event gets a row of its own once the event is done or over, in the
 * shops section if the game has one; `section` stays the event's own.
 */
export function eventSections(cfg: EventsConfig, now: number, marks: EventMark[] = []): { id: EventSection; name: string; events: ShownEvent[] }[] {
  const resets = cfg.resets.flatMap((r): ListedEvent[] => {
    const base = { name: r.name, cardName: r.cardName, section: r.section ?? 'endgame', reward: r.reward, series: r.series, order: r.order, own: r.own, pinned: r.pinned }
    if ('rounds' in r) return [{ ...base, round: true, warn: r.warn, ...weeklyRound(r.rounds, now) }]
    if ('day' in r) return [{ ...base, resets: true, ...currentSeason(r.day, r.hour, cfg.serverOffset, now) }]
    const round = currentRound(r, now)
    if (!round) return []
    if (!r.parts) return [{ ...base, ...round }]
    const progress = taskProgress(r.name, r.parts, round.start, marks)
    return progress ? [{ ...base, ...round, progress }] : []
  })
  const shown = [...cfg.list, ...resets].flatMap((e): ShownEvent[] => {
    const status = eventStatus(e, now)
    const mark = markOf(marks, e)
    const shop = e.shop ? eventStatus({ start: e.start, end: e.shop.end }, now) : 'over'
    const event: ShownEvent[] = status === 'over' ? [] : [{ ...e, status, mark }]
    if (shop === 'over' || (status !== 'over' && (status === 'upcoming' || mark !== 'done'))) return event
    return [...event, { ...e, status: shop, shopOnly: true, mark: markOf(marks, { ...e, shopOnly: true }) }]
  })
  const when = (e: ShownEvent) => (e.startUnknown ? Infinity : e.status === 'upcoming' ? Date.parse(e.start) : e.end ? Date.parse(closes(e)!) : Infinity)
  const rank = (e: ShownEvent) => (e.lowPriority ? 2 : 0) + (e.status === 'upcoming' ? 1 : 0)
  const order = (a: ShownEvent, b: ShownEvent) => (a.order ?? 0) - (b.order ?? 0) || rank(a) - rank(b) || (when(a) === when(b) ? a.name.localeCompare(b.name) : when(a) - when(b))
  const hasShops = cfg.sections.some((s) => s.id === 'shops')
  const moved = (e: ShownEvent) => hasShops && !!e.shopOnly
  const tagged = (e: ShownEvent) => (moved(e) ? { ...e, tag: cfg.sections.find((s) => s.id === e.section)?.shopTag ?? e.tag } : e)
  return cfg.sections.map(({ id, name }) => ({ id, name, events: tuckUnder(shown.filter((e) => (moved(e) ? 'shops' : e.section) === id).map(tagged).sort(order)) }))
}

/** The listed event that one of the user's entries is part of, from the events of its section. */
export function parentOf(e: ShownEvent, events: ShownEvent[]): ShownEvent | undefined {
  const under = e.custom?.under
  return under && events.find((p) => !p.custom && !p.shopOnly && p.name === under.name && p.start === under.start)
}

/** Puts the user's entries that belong to an event right under it, whatever their own time. */
function tuckUnder(events: ShownEvent[]): ShownEvent[] {
  const top = events.filter((e) => !parentOf(e, events))
  return top.length === events.length ? events : top.flatMap((p) => [p, ...events.filter((e) => parentOf(e, events) === p)])
}

/** "12d 4h", "5h 20m" or "20m". */
export function formatTimeLeft(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000))
  const d = Math.floor(minutes / 1440)
  const h = Math.floor((minutes % 1440) / 60)
  if (d) return h ? `${d}d ${h}h` : `${d}d`
  return h ? `${h}h ${minutes % 60}m` : `${minutes}m`
}
