import type { EventSection, EventsConfig, GameEvent } from '../games/events/types'

export const EVENT_SECTIONS: { id: EventSection; name: string }[] = [
  { id: 'limited', name: 'In-game limited events' },
  { id: 'endgame', name: 'End game resets' },
  { id: 'resin', name: 'Bonus rewards for resin' },
  { id: 'longterm', name: 'Long-term bonus rewards' },
  { id: 'web', name: 'Web events' },
]

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** "Ending soon" from this long before the end. */
export const SOON_MS = 3 * DAY

export type EventStatus = 'upcoming' | 'live' | 'soon' | 'over'

export function eventStatus(event: Pick<GameEvent, 'start' | 'end'>, now: number): EventStatus {
  if (now < Date.parse(event.start)) return 'upcoming'
  if (!event.end) return 'live'
  const left = Date.parse(event.end) - now
  return left <= 0 ? 'over' : left <= SOON_MS ? 'soon' : 'live'
}

/** The running season of a mode that starts over on `day` of each month, at `hour` on the server's clock. */
export function currentSeason(day: number, hour: number, serverOffset: number, now: number): { start: string; end: string } {
  const at = (month: number) => Date.UTC(server.getUTCFullYear(), month, day, hour) - serverOffset * HOUR
  const server = new Date(now + serverOffset * HOUR)
  const month = server.getUTCMonth()
  const first = at(month) <= now ? month : month - 1
  return { start: new Date(at(first)).toISOString(), end: new Date(at(first + 1)).toISOString() }
}

/** What the user said about an event. */
export interface EventMark {
  name: string
  start: string
  mark: 'done' | 'ignored'
  /** Counts for every season, not just this one (ignored end game modes). */
  always?: boolean
}

// A corrected start date shouldn't lose the mark, but the next run of a returning event is a new one.
const SAME_RUN_MS = 7 * DAY
const KEEP_MARKS_MS = 365 * DAY

const matches = (m: EventMark, e: Pick<GameEvent, 'name' | 'start'>) =>
  m.name === e.name && (!!m.always || Math.abs(Date.parse(m.start) - Date.parse(e.start)) < SAME_RUN_MS)

/** The marks after the user marks an event, or clears its mark (null). Marks of long-gone events are dropped. */
export function markEvent(marks: EventMark[], event: GameEvent, mark: EventMark['mark'] | null, now: number): EventMark[] {
  const kept = marks.filter((m) => !matches(m, event) && (m.always || now - Date.parse(m.start) < KEEP_MARKS_MS))
  if (!mark) return kept
  const always = mark === 'ignored' && event.section === 'endgame'
  return [...kept, { name: event.name, start: event.start, mark, ...(always && { always }) }]
}

export interface ShownEvent extends GameEvent {
  status: Exclude<EventStatus, 'over'>
  mark?: EventMark['mark']
}

/**
 * Every section with its events: running ones first (ending soonest on top), then upcoming ones by
 * start. Marking one done or ignored doesn't move it.
 */
export function eventSections(cfg: EventsConfig, now: number, marks: EventMark[] = []): { id: EventSection; name: string; events: ShownEvent[] }[] {
  const resets = cfg.resets.map((r): GameEvent => ({ name: r.name, section: 'endgame', ...currentSeason(r.day, r.hour, cfg.serverOffset, now) }))
  const shown = [...cfg.list, ...resets].flatMap((e): ShownEvent[] => {
    const status = eventStatus(e, now)
    return status === 'over' ? [] : [{ ...e, status, mark: marks.find((m) => matches(m, e))?.mark }]
  })
  const when = (e: ShownEvent) => (e.status === 'upcoming' ? Date.parse(e.start) : e.end ? Date.parse(e.end) : Infinity)
  const rank = (e: ShownEvent) => (e.lowPriority ? 2 : 0) + (e.status === 'upcoming' ? 1 : 0)
  const order = (a: ShownEvent, b: ShownEvent) => rank(a) - rank(b) || (when(a) === when(b) ? a.name.localeCompare(b.name) : when(a) - when(b))
  return EVENT_SECTIONS.map((s) => ({ ...s, events: shown.filter((e) => e.section === s.id).sort(order) }))
}

/** "12d 4h", "5h 20m" or "20m". */
export function formatTimeLeft(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000))
  const d = Math.floor(minutes / 1440)
  const h = Math.floor((minutes % 1440) / 60)
  if (d) return h ? `${d}d ${h}h` : `${d}d`
  return h ? `${h}h ${minutes % 60}m` : `${minutes}m`
}
