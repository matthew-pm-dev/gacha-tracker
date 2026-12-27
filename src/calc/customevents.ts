import type { CustomInfo, EventsConfig, EventSection, GameEvent, ListedEvent, WeeklyRounds } from '../games/events/types'
import { currentRound, eventSections, markEvent, markOf, type EventMark, type ShownEvent } from './events'
import { MAX_VERSION_DAYS, nextPatch, type VersionList } from './patches'

// The user's own entries on the Events tab: when they run, and which of them the saved list has too.
// The rules and why: "The user's own entries" in docs/EVENTS.md.

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** What makes an entry come back. Without one it's gone after its end. */
export type Repeat =
  | { kind: 'days'; days: number }
  /** Same day and time every month, on the server's clock. */
  | { kind: 'month' }
  | { kind: 'patch' }
  /** Whenever the event in `link` does. */
  | { kind: 'event' }

/** The listed event an entry belongs to. It's found again by its series, where names change. */
export interface EventLink {
  section: EventSection
  name: string
  series?: string
  /** The run it was linked to, which is the only one for an entry that doesn't repeat. */
  start: string
  end?: string
}

export interface CustomEvent {
  id: string
  name: string
  note?: string
  /** Belongs to this event: shown right under it, in its section. */
  link?: EventLink
  /** Missing: shown in the section for the user's own entries. A linked event's section goes first. */
  section?: EventSection
  /** 'event': by the same rules as the event it's part of. */
  overview: boolean | 'event'
  /** When it was added. */
  start: string
  /** The first end, for repeats too. Missing when the patch or the linked event says when it ends. */
  end?: string
  /** A one-time entry that ends with this version, whenever that turns out to be. `end` is what was known when it was saved. */
  untilPatch?: string
  repeat?: Repeat
  /** The event on the saved list that this turned out to be: it's shown there instead. */
  merged?: { name: string; section: EventSection; start: string; end?: string }
  /** Events (series or names) that the user said are something else. */
  separate?: string[]
}

export interface CustomContext {
  cfg: EventsConfig
  versions?: VersionList
}

type Round = Pick<ListedEvent, 'start' | 'end' | 'startUnknown' | 'resets' | 'round' | 'warn'> & { estimated?: boolean; under?: CustomInfo['under'] }

const iso = (ms: number) => new Date(ms).toISOString()

/** The usual 3 days and 1 day would keep a short repeat orange or red all the time. */
const warnFor = (days: number): WeeklyRounds['warn'] => (days < 7 ? { soon: days * 6, last: days * 2 } : undefined)

/** A monthly round. A day the month doesn't have becomes its last one. */
function monthRound(end: string, serverOffset: number, now: number): { start: number; end: number } {
  const first = new Date(Date.parse(end) + serverOffset * HOUR)
  const time = first.getTime() % DAY
  const at = (k: number) => {
    const month = first.getUTCMonth() + k
    const days = new Date(Date.UTC(first.getUTCFullYear(), month + 1, 0)).getUTCDate()
    return Date.UTC(first.getUTCFullYear(), month, Math.min(first.getUTCDate(), days)) + time - serverOffset * HOUR
  }
  let k = 0
  while (at(k) <= now) k++
  return { start: at(k - 1), end: at(k) }
}

/** When a version is over: known, or estimated from how long the last few ran. */
function patchEnd({ cfg, versions = [] }: CustomContext, version: string): { end?: number; estimated?: boolean } {
  const i = versions.findIndex((v) => v[0] === version)
  if (i < 0) return {}
  const at = (date: string) => Date.parse(date + cfg.patchTime)
  if (versions[i + 1]) return { end: at(versions[i + 1][1]) }
  // The main story of most games ends with the patch, by the official notes. That beats an estimate.
  // The next patch's story can be listed before its version is: that one ends too late to be this one's.
  const start = at(versions[i][1])
  const story = cfg.list.find((e) => e.stays && e.end && Date.parse(e.start) >= start - DAY && Date.parse(e.end) - start < MAX_VERSION_DAYS * DAY)
  if (story) return { end: Date.parse(story.end!) }
  const next = nextPatch(versions, versions[i][1])
  return next ? { end: at(next.date), estimated: next.estimated } : {}
}

/** The running patch, up to the next one: known, estimated, or missing when it's overdue. */
export function livePatch(ctx: CustomContext, now: number): { version: string; start: string; end?: string; estimated?: boolean } | null {
  const { cfg, versions } = ctx
  if (!cfg.patchTime || !versions?.length) return null
  const live = versions.findLast((v) => Date.parse(v[1] + cfg.patchTime) <= now)
  if (!live) return null
  const { end, estimated } = patchEnd(ctx, live[0])
  return { version: live[0], start: iso(Date.parse(live[1] + cfg.patchTime)), ...(end && end > now && { end: iso(end), estimated }) }
}

const SAME_RUN_MS = 7 * DAY
/** A corrected start is still the same run, but the next round of something short isn't. */
const sameRun = (link: EventLink, e: GameEvent) =>
  Math.abs(Date.parse(e.start) - Date.parse(link.start)) < (e.end ? Math.min(SAME_RUN_MS, (Date.parse(e.end) - Date.parse(e.start)) / 2) : SAME_RUN_MS)

/** The event an entry belongs to, while it's listed. The next run can be listed already: the running one goes first. */
function hostOf(c: CustomEvent, listed: ShownEvent[]): ShownEvent | undefined {
  const { link, repeat } = c
  if (!link) return undefined
  const hosts = listed.filter((e) => !e.shopOnly && e.section === link.section && (link.series ? e.series === link.series : e.name === link.name) && (!!repeat || sameRun(link, e)))
  return hosts.find((e) => e.status !== 'upcoming') ?? hosts[0]
}

/** Events that come back, or probably do: what an entry that repeats with an event would usually go with. */
export const likelyToReturn = (e: ShownEvent) => !!e.resets || !!e.round || !!e.series || ['endgame', 'weekly', 'seasonal', 'resin'].includes(e.section)

/** Everything on the saved list that an entry can follow or be a duplicate of. */
export const listedEvents = (cfg: EventsConfig, now: number, marks: EventMark[] = []): ShownEvent[] => eventSections(cfg, now, marks).flatMap((s) => s.events)

const later = (a: string, b: string) => (Date.parse(a) > Date.parse(b) ? a : b)
const sooner = (a: string | undefined, b: string | undefined) => (a && b ? (Date.parse(a) < Date.parse(b) ? a : b) : (a ?? b))

/** The entry's running round, or null when there's nothing to show. */
function roundOf(c: CustomEvent, ctx: CustomContext, now: number, listed: ShownEvent[]): Round | null {
  const { link, repeat } = c
  if (!link) return ownRound(c, ctx, now)
  const host = hostOf(c, listed)
  if (!host) {
    // Off the list before its end (renamed, say): a one-time entry goes on by itself.
    const end = sooner(c.end, link.end)
    return repeat || !end ? null : { start: link.start, end }
  }
  const under = { name: host.name, start: host.start }
  const { start, end, startUnknown, resets, round, warn } = host
  if (repeat?.kind === 'event') return { start, end, startUnknown, resets, round, warn, under }
  if (!repeat && !c.end && !c.untilPatch) return { start, end, startUnknown, warn, under }
  // Its own time, but never outside the event's.
  const own = ownRound(c, ctx, now)
  if (!own) return null
  const first = sooner(own.end, end)
  return { ...own, start: later(own.start, start), end: first, estimated: own.estimated && first === own.end, startUnknown, under }
}

function ownRound(c: CustomEvent, ctx: CustomContext, now: number): Round | null {
  const { repeat } = c
  if (repeat?.kind === 'patch') {
    const patch = livePatch(ctx, now)
    return patch && { start: patch.start, end: patch.end, estimated: patch.estimated, resets: true }
  }
  if (!repeat && c.untilPatch) {
    const { end, estimated } = patchEnd(ctx, c.untilPatch)
    // Past an estimate, the patch is still running: the next one would be in the list.
    if (estimated && end! <= now) return { start: c.start }
    return { start: c.start, end: end ? iso(end) : c.end, estimated }
  }
  if (!c.end || repeat?.kind === 'event') return null
  if (!repeat) return { start: c.start, end: c.end }
  const end = Date.parse(c.end)
  const { start, end: until } =
    repeat.kind === 'month'
      ? monthRound(c.end, ctx.cfg.serverOffset, now)
      : now < end
        ? { start: end - repeat.days * DAY, end }
        : toMs(currentRound({ days: repeat.days, from: c.end }, now)!)
  const warn = repeat.kind === 'days' ? warnFor(repeat.days) : undefined
  // The first end can be further away than one round.
  if (now < end) return { start: start > now ? c.start : iso(start), end: c.end, resets: true, warn }
  return { start: iso(start), end: iso(until), resets: true, warn }
}
const toMs = (r: { start: string; end: string }) => ({ start: Date.parse(r.start), end: Date.parse(r.end) })

/** "every 7 days"; empty for something that happens once. */
export function repeatText(repeat: Repeat | undefined): string {
  if (!repeat) return ''
  if (repeat.kind === 'days') return repeat.days === 1 ? 'every day' : repeat.days === 7 ? 'every week' : `every ${repeat.days} days`
  if (repeat.kind === 'month') return 'every month'
  if (repeat.kind === 'patch') return 'every patch'
  return 'with the event'
}

/** The listed event an entry was merged into, while that's around. */
const mergedInto = (c: CustomEvent, listed: ShownEvent[]) =>
  c.merged &&
  listed.find(
    (e) =>
      e.name === c.merged!.name && e.section === c.merged!.section && (!!c.repeat || Math.abs(Date.parse(e.start) - Date.parse(c.merged!.start)) < SAME_RUN_MS),
  )

/** Merged into an event that has ended: done with, even if the user's own end was later. */
const mergedAway = (c: CustomEvent, now: number) => !c.repeat && !!c.merged?.end && now >= Date.parse(c.merged.end)

/** The game's events with the user's own among them. Everything that shows events starts from this. */
export function withCustom(ctx: CustomContext, customs: CustomEvent[], now: number): EventsConfig {
  const { cfg } = ctx
  if (!customs.length) return cfg
  const listed = listedEvents(cfg, now)
  const own = new Map<string, NonNullable<GameEvent['own']>>()
  const key = (e: Pick<GameEvent, 'name' | 'section'>) => `${e.section} ${e.name}`
  const added = customs.flatMap((c): ListedEvent[] => {
    const target = mergedInto(c, listed)
    if (target) {
      own.set(key(target), { id: c.id, note: c.note, overview: c.overview === true })
      return []
    }
    const round = mergedAway(c, now) ? null : roundOf(c, ctx, now, listed)
    if (!round) return []
    const { estimated, under, ...times } = round
    const wanted = c.link?.section ?? c.section
    const section = wanted && cfg.sections.some((s) => s.id === wanted) ? wanted : 'custom'
    // Not above what the section puts first.
    const order = cfg.list.some((e) => e.section === section && e.order) || cfg.resets.some((r) => (r.section ?? 'endgame') === section && r.order) ? 999 : undefined
    return [{ ...times, order, name: c.name, section, reward: c.note, custom: { id: c.id, overview: c.overview, repeats: repeatText(c.repeat) || undefined, estimated, under } }]
  })
  const sections = [...cfg.sections]
  sections.splice(sections.findIndex((s) => s.id === 'limited') + 1, 0, { id: 'custom', name: 'Custom' })
  return {
    ...cfg,
    sections,
    list: [...cfg.list.map((e) => ({ ...e, own: own.get(key(e)) })), ...added],
    resets: cfg.resets.map((r) => ({ ...r, own: own.get(key({ name: r.name, section: r.section ?? 'endgame' })) })),
  }
}

// ---- Duplicates ----

const SMALL_WORDS = new Set(['the', 'of', 'a', 'an', 'and', 'in', 'to', 'event'])
const words = (name: string) =>
  name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/['’\p{M}]/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !SMALL_WORDS.has(w))

/** Letters to add, remove or change to get from one to the other. */
function typos(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

/** Whether what the user typed looks like a listed event's name: 'same', 'close' or not at all. */
export function compareNames(typed: string, listed: string): 'same' | 'close' | null {
  const a = words(typed)
  const b = words(listed)
  const [ja, jb] = [a.join(''), b.join('')]
  if (!ja || !jb) return null
  if (ja === jb) return 'same'
  const numbers = (w: string[]) => w.filter((x) => /^\d+$/.test(x)).join(' ')
  // Part of the name is enough, but not the other way round: "Abyss floor 12" is a task of its own.
  if (ja.length >= 5 && ` ${b.join(' ')} `.includes(` ${a.join(' ')} `)) return 'close'
  if (numbers(a) !== numbers(b)) return null
  const common = a.filter((w) => b.includes(w)).length
  if ((2 * common) / (a.length + b.length) >= 0.8) return 'close'
  return Math.min(ja.length, jb.length) >= 6 && typos(ja, jb) <= Math.ceil(Math.max(ja.length, jb.length) * 0.15) ? 'close' : null
}

export interface Duplicate {
  custom: CustomEvent
  /** The user's entry as it's shown now. */
  shown: ShownEvent
  event: ShownEvent
}

/** What "keep both" is remembered by. */
const separateKey = (e: GameEvent) => e.series ?? e.name

/** The user's entries that the saved list seems to have too. Ones linked to an event are about something else on purpose. */
export function findDuplicates(ctx: CustomContext, customs: CustomEvent[], marks: EventMark[], now: number): Duplicate[] {
  const open = customs.filter((c) => !c.link)
  if (!open.length) return []
  const shown = listedEvents(withCustom(ctx, open, now), now, marks)
  const listed = shown.filter((e) => !e.custom && !e.own && !e.shopOnly && e.mark !== 'ignored' && e.mark !== 'always')
  return open.flatMap((custom): Duplicate[] => {
    const mine = shown.find((e) => e.custom?.id === custom.id)
    if (!mine) return []
    const matches = listed.flatMap((event) => {
      const alike = custom.separate?.includes(separateKey(event)) ? null : compareNames(custom.name, event.name)
      if (!alike || (mine.end && Date.parse(event.start) >= Date.parse(mine.end))) return []
      const apart = mine.end && event.end ? Math.abs(Date.parse(mine.end) - Date.parse(event.end)) : 0
      // A name that's only close needs the time to agree too.
      return alike === 'same' || apart <= 3 * DAY ? [{ event, rank: (alike === 'same' ? 0 : 1e15) + apart }] : []
    })
    const best = matches.sort((a, b) => a.rank - b.rank)[0]
    return best ? [{ custom, shown: mine, event: best.event }] : []
  })
}

/** Merges an entry into the listed event: it keeps the user's subtitle, Overview choice and done mark. */
export function mergeDuplicate({ custom, shown, event }: Duplicate, marks: EventMark[], now: number): { custom: CustomEvent; marks: EventMark[] } {
  const done = markOf(marks, shown) === 'done' && !event.mark && event.status !== 'upcoming'
  return {
    custom: { ...custom, merged: { name: event.name, section: event.section, start: event.start, end: event.end } },
    marks: done ? markEvent(marks, event, 'done', now) : marks,
  }
}

/** The entry after the user says it isn't that event, so it isn't asked again. Also undoes a merge. */
export function keepSeparate(custom: CustomEvent, event: GameEvent): CustomEvent {
  const { merged: _, ...rest } = custom
  return { ...rest, separate: [...new Set([...(custom.separate ?? []), separateKey(event)])] }
}

const KEEP_MS = 30 * DAY

/** Without entries that ended a while ago. */
export const dropOld = (customs: CustomEvent[], now: number) =>
  customs.filter((c) => {
    const ends = [c.end, c.link?.end, c.merged?.end].flatMap((e) => (e ? [Date.parse(e)] : []))
    return c.repeat || !ends.length || now - Math.max(...ends) < KEEP_MS
  })

// ---- Typing ----

const UNITS: Record<string, number> = { w: 7 * DAY, d: DAY, h: HOUR, m: MINUTE }

/** "12d 4h", "5 hours 20 min" or "1w"; a number by itself is days. Null when it isn't a time. */
export function parseTimeLeft(text: string): number | null {
  const t = text.trim().toLowerCase().replaceAll(',', ' ')
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t) * DAY || null
  const part = /(\d+(?:\.\d+)?)\s*(weeks?|w|days?|d|hours?|hrs?|h|minutes?|mins?|m)(?![a-z])\s*/y
  let ms = 0
  while (part.lastIndex < t.length) {
    const from = part.lastIndex
    const found = part.exec(t)
    if (!found || part.lastIndex === from) return null
    ms += Number(found[1]) * UNITS[found[2][0]]
  }
  return ms || null
}
