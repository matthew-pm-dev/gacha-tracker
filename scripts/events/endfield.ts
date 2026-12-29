// Sorts Arknights: Endfield's events. The rules are explained in docs/EVENTS.md. The official patch
// notes are the main list; the wiki adds the patch's end, what the notes leave out, and the next patch early.
import type { EventSection, GameEvent } from '../../src/games/events/types.ts'
import { isoTime, plain, STORY_SERIES } from './parse.ts'

/** A notice from the official news feed. */
export interface Bulletin {
  cid: string
  title: string
  displayTime: number
}
/** A row of the wiki's event table. Times are UTC, empty when there are none. */
export interface WikiEvent {
  Event: string
  Type: string
  AmeuStartTime: string
  AmeuEndTime: string
}
export interface WikiVersion {
  Version: string
  NewsNumber: string
  StartTime: string
  EndTime: string
}
/** The end is missing while no source gives it. */
export interface EndfieldPatch {
  start: string
  end?: string
}

/** A notice's text as lines. */
export function bulletinLines(html: string): string[] {
  return html
    .replace(/<\/(?:p|h\d|li|tr|div)>|<br[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

/** The newest patch notes in the feed. */
export const latestNotes = (list: Bulletin[]) =>
  list.filter((b) => /^\[.+\] Version Update Notes$/.test(b.title)).sort((a, b) => b.displayTime - a.displayTime)[0] as Bulletin | undefined

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** "Dec. 23, 2030 at 11:59", "June 5, 2030 at 04:00" or "2030/03/29 11:59", on America's clock. */
function date(text: string): string | undefined {
  const digits = /(\d{4})\/(\d\d)\/(\d\d) (\d\d:\d\d)/.exec(text)
  if (digits) return isoTime(`${digits[1]}-${digits[2]}-${digits[3]} ${digits[4]}`, '')
  const words = /([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}), (\d{4}) at (\d\d:\d\d)/.exec(text)
  const month = words ? MONTHS.indexOf(words[1].toLowerCase()) + 1 : 0
  return month ? isoTime(`${words![3]}-${String(month).padStart(2, '0')}-${words![2].padStart(2, '0')} ${words![4]}`, '') : undefined
}

interface Period {
  start?: string
  end?: string
}
function period(text: string, patch: EndfieldPatch): Period {
  if (/^Throughout the /.test(text)) return { start: patch.start, end: patch.end }
  const [from, to] = text.split(/ [–—-] /)
  return {
    start: date(from) ?? (/^After /.test(from) ? patch.start : undefined),
    end: to ? (date(to) ?? (/^Before .*version update/.test(to) ? patch.end : undefined)) : undefined,
  }
}

/** When America's servers opened after maintenance, and the patch's end from the wiki. */
export function endfieldPatch(lines: string[], version: WikiVersion | undefined): EndfieldPatch | undefined {
  const maintenance = lines.find((l) => /^Americas \/ Europe Server: .*\(UTC-5\)/.test(l))
  const start = (maintenance && period(maintenance, { start: '' }).end) || utc(version?.StartTime)
  if (!start) return undefined
  const end = utc(version?.EndTime)
  return end && Date.parse(end) > Date.parse(start) ? { start, end } : { start }
}

/** "2030-03-01 17:00:00" from the wiki's table. */
const utc = (time: string | undefined) => (time ? isoTime(time, 'UTC+0') : undefined)

type Kind = { hidden: string } | { section: EventSection; series?: string; unknown?: string }

const LIMITED = /^(?:fun & games|challenge|guide|camera|building|aic production|supply|space exploration|fest|celebration|limited-time)$/

/** Where an event goes, from its name, the kind the game gives it, and its text if there is any. */
export function endfieldKind(name: string, kind: string, text = ''): Kind {
  const k = kind
    .replace(/ Event$/i, '')
    .trim()
    .toLowerCase()
  if (/headhunting/.test(k) || / Issue$/.test(name)) return { hidden: 'banner' }
  if (/permanent|beginner|early unlock/.test(k)) return { hidden: 'permanent' }
  // A patch without main missions has one of these as its main story. The mission and its rewards stay.
  if (/narrative/.test(k)) return { section: 'story', series: STORY_SERIES }
  if (/^(?:return|mail|sharing)$/.test(k)) return { hidden: k }

  if (/^Contingency Contract\b/.test(name)) return { section: 'endgame', series: 'Contingency Contract' }
  if (/^Monumental /.test(name)) return { section: 'endgame', series: 'Umbral Monument' }
  if (k === 'echoes of war') return { section: 'endgame', series: 'Echoes of War' }
  if (/^Sanity |^Contingency Readiness/.test(name) || /sanity/.test(k)) return { section: 'resin' }
  if (/sign-in/.test(k) || / Sign-In$/.test(name) || k === 'giveaway') return { section: 'login' }
  if (k === 'celebration' && /\bsign in for|every day\b/i.test(text)) return { section: 'login' }
  if (k === 'tribute') return { section: 'spending' }
  if (k === 'web' || /\bweb event\b|event webpage/i.test(text)) return { section: 'web' }
  return LIMITED.test(k) ? { section: 'limited' } : { section: 'limited', unknown: kind || 'none' }
}

function rewardOf(section: EventSection, text: string): string {
  if (section === 'resin') return /Sanity/.test(text) ? 'Free Sanity for daily missions' : ''
  const operator = /(\d★) operator \[([^\]]+)\]/.exec(text)
  const oroberyl = /\[Oroberyls?\]\s?×([\d,]+)/.exec(text)?.[1].replaceAll(',', '')
  const permits = /\[([^\]]*HH Permit)\]\s?×(\d+)/.exec(text)
  return [
    section === 'login' && operator ? `Free ${operator[1]}: ${operator[2]}` : '',
    oroberyl ? `${Number(oroberyl).toLocaleString('en-CA')} Oroberyl` : '',
    permits ? `${permits[2]} ${permits[1]}${permits[2] === '1' ? '' : 's'}` : '',
  ]
    .filter(Boolean)
    .join(', ')
}

const TIMES = ['Event Time', 'Event Availability', 'Season Update', 'Update Time', 'Availability']

/** The runs an entry lists. Dates that differ per server are on lines of their own. */
function periods(body: string[], patch: EndfieldPatch): Period[] {
  for (const label of TIMES) {
    const at = body.findIndex((l) => new RegExp(`^[·■] ?${label}:`).test(l))
    if (at < 0) continue
    const rest = body[at].replace(/^[^:]*:\s*/, '')
    if (rest) return [period(rest, patch)]
    const runs: Period[] = []
    let asia = false
    for (const line of body.slice(at + 1)) {
      if (/^[·■※○]/.test(line)) break
      const server = /^(Asia|Americas \/ Europe) Server:\s*/.exec(line)
      if (server) asia = server[1] === 'Asia'
      const dates = line.slice(server?.[0].length ?? 0)
      if (dates && !asia) runs.push(period(dates, patch))
    }
    return runs
  }
  // 1.1's way: "New spatial set [X] opens: 2030/03/29 12:00".
  const opens = body.find((l) => / opens: /.test(l))
  return opens ? [period(opens.replace(/^.* opens: /, ''), patch)] : []
}

/** A shop that stays open after its event. */
function shopOf(body: string[], patch: EndfieldPatch, eventEnd: string | undefined): GameEvent['shop'] {
  for (const line of body) {
    const m = /^· ?\[?([^\]:]+?)\]? Availability: (.*)$/.exec(line)
    if (!m || m[1] === 'Event') continue
    const { end } = period(m[2], patch)
    if (end && eventEnd && Date.parse(end) > Date.parse(eventEnd)) return { name: m[1], end }
  }
  return undefined
}

/** The numbered entries under a "■" heading, each with its lines. */
function entries(lines: string[], heading: RegExp): { title: string; body: string[] }[] {
  // 1.5 also starts "■ Event Time:" with the heading's mark.
  const isHeading = (l: string) => /^(?:■ ?[^:]*|▼.*)$/.test(l)
  const from = lines.findIndex((l) => isHeading(l) && heading.test(l))
  if (from < 0) return []
  const found: { title: string; body: string[] }[] = []
  for (const line of lines.slice(from + 1)) {
    if (isHeading(line)) break
    if (/^\d+\. /.test(line)) found.push({ title: line.replace(/^\d+\. /, ''), body: [] })
    else found.at(-1)?.body.push(line)
  }
  return found
}

const bracketed = (text: string) => [...text.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1])
const outside = (text: string) => text.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()

export interface Read {
  events: GameEvent[]
  /** Every name in the notes, hidden ones included. */
  names: string[]
  log: string[]
  problems: string[]
}

/** The events in the patch notes, finished ones included. */
export function endfieldNotes(lines: string[], patch: EndfieldPatch): Read {
  const result: Read = { events: [], names: [], log: [], problems: [] }
  const add = (name: string, kind: string, body: string[], fixed?: Kind, usualEnd?: string) => {
    const text = body.join('\n')
    const sorted = fixed ?? endfieldKind(name, kind, text)
    result.names.push(name)
    if ('hidden' in sorted) return void result.log.push(`Hidden: ${name} (${sorted.hidden})`)
    const runs = periods(body, patch).filter((p) => p.start)
    if (!runs.length) return void result.problems.push(`${name}: its dates couldn't be read from the patch notes. Left out.`)
    if (sorted.unknown) result.problems.push(`${name}: new kind of event, "${sorted.unknown}". Shown under in-game limited until it has a rule.`)
    for (const { start, end = usualEnd } of runs) {
      const event: GameEvent = { name, section: sorted.section, start: start! }
      if (end) event.end = end
      if (sorted.section === 'story') event.stays = true
      const reward = rewardOf(sorted.section, text)
      if (reward) event.reward = reward
      if (sorted.series) event.series = sorted.series
      const shop = shopOf(body, patch, end)
      if (shop) event.shop = shop
      result.events.push(event)
    }
  }

  // "Available up to [Chapter II Process VIII: Paint with Fresh Ink]"
  for (const { body } of entries(lines, /^■ ?New Stories$/).filter((s) => /^Main Missions?$/.test(s.title))) {
    const last = bracketed(body.join(' ')).at(-1)
    if (!last) continue
    const [, chapter, name] = /^(Chapter [^:]+): (.+)$/.exec(last) ?? [undefined, '', last]
    result.events.push({ name, section: 'story', start: patch.start, ...(patch.end && { end: patch.end }), stays: true, ...(chapter && { reward: chapter }), series: STORY_SERIES })
  }

  for (const { title, body } of entries(lines, /^■ ?New Events$/)) add(bracketed(title)[0] ?? title, outside(title), body)

  for (const { title, body } of entries(lines, /^■ ?Events? & Gameplay Updates$/)) {
    const names = bracketed(title)
    if (names[0] === 'Echoes of War') {
      body.forEach((line, i) => {
        const season = /^○ ?\[(Season of [^\]]+)\]/.exec(line)?.[1]
        if (!season) return
        const next = body.slice(i + 1).findIndex((l) => l.startsWith('○'))
        const about = body.slice(i + 1, next < 0 ? undefined : i + 1 + next)
        add(`Echoes of War: ${season}`, 'Echoes of War', about)
        if (!/\b3 cycles\b/.test(about.join(' '))) result.problems.push(`Echoes of War: the notes don't say ${season} has 3 cycles, which is what its rotation dates are worked out from.`)
      })
    } else if (names[0] === 'Umbral Monument') {
      // The stages are permanent; the rewards that come with a new series aren't.
      const name = bracketed(body.join(' ')).find((n) => n.startsWith('Monumental '))
      if (name) add(name, 'Challenge Event', body)
      else result.problems.push('Umbral Monument was updated, but no event was found with it.')
    } else if (/puzzle|spatial set/i.test(`${title} ${body.join(' ')}`)) {
      // The stages are permanent, but come with a limited event. The notes don't give its end: it's the patch's.
      const set = /spatial set \[([^\]]+)\]/i.exec(body.join(' '))?.[1]
      add(`${(names[0] ?? title).replace(/ Special Edition$/, '')}${set ? `: ${set}` : ''}`, 'Puzzle', body, { section: 'limited', series: names[0]?.replace(/ Special Edition$/, '') }, patch.end)
    } else if (/ Event$/.test(title) && body.some((l) => l.startsWith('· Event Time:'))) {
      // "[A mode] Permanent Gameplay Mode & [An event] Challenge Event"
      add(names.at(-1) ?? title, outside(title).replace(/^.* & /, ''), body)
    } else if (names[0] !== 'Etchspace Salvage') {
      result.problems.push(`"${title}" in the patch notes isn't a known game mode. Left out until it has a rule.`)
    }
  }
  if (!result.events.some((e) => e.section === 'story')) result.problems.push('No main story found in the patch notes: has their layout changed?')
  // Coming in 2.X; how it resets decides where it goes. See TODO.md.
  if (lines.some((l) => l.includes('Shattered Protocol'))) result.problems.push('The patch notes mention Shattered Protocol: decide its section (see TODO.md).')
  return result
}

/** A notice about one event, for those the patch notes skip ("[X] Celebration Event Details"). */
export const eventNotice = (b: Bulletin) => {
  const m = /^(\[.+\]) (.*Event) Details$/.exec(b.title)
  return m ? { name: bracketed(m[1]).join(': '), kind: m[2] } : undefined
}
export function sortEventNotice(name: string, kind: string, lines: string[], patch: EndfieldPatch): GameEvent | undefined {
  const text = lines.join('\n')
  const at = lines.findIndex((l) => /^▼.*Event Time$/.test(l))
  if (at < 0) return undefined
  const times = lines.slice(at + 1)
  const line = times.find((l) => /^Americas \/ Europe Server: /.test(l)) ?? times.find((l) => date(l) || /^Throughout /.test(l))
  const dates = period((line ?? '').replace(/^Americas \/ Europe Server: /, ''), patch)
  const sorted = endfieldKind(name, kind, text)
  if (!dates.start || 'hidden' in sorted) return undefined
  // "Before version update" in a notice from the last patch means that patch's end, so it's over.
  if (Date.parse(dates.start) < Date.parse(patch.start) && dates.end === patch.end) return undefined
  const event: GameEvent = { name, section: sorted.section, start: dates.start }
  if (dates.end) event.end = dates.end
  if (sorted.section === 'story') event.stays = true
  if (sorted.series) event.series = sorted.series
  const reward = rewardOf(sorted.section, text)
  if (reward) event.reward = reward
  if (/Returning Members|invite code/i.test(text)) event.lowPriority = true
  return event
}

const sameName = (a: string, b: string) => {
  const [x, y] = [plain(a), plain(b)]
  return x === y || (Math.min(x.length, y.length) >= 10 && (x.includes(y) || y.includes(x)))
}

/**
 * What only the wiki has: events the notes don't name, and everything of the next patch, which it
 * lists some days early.
 */
export function wikiOnly(rows: WikiEvent[], names: string[], patch: EndfieldPatch, now: number): Omit<Read, 'names'> {
  const result: Omit<Read, 'names'> = { events: [], log: [], problems: [] }
  for (const row of rows) {
    const start = utc(row.AmeuStartTime)
    if (!start) continue
    let end = utc(row.AmeuEndTime)
    if (end ? Date.parse(end) <= now && Date.parse(end) > Date.parse(start) : Date.parse(start) < Date.parse(patch.start)) continue
    if (end && Date.parse(end) <= Date.parse(start)) {
      if (Date.parse(start) < Date.parse(patch.start)) continue
      result.problems.push(`${row.Event}: it ends before it starts on the wiki. Shown without an end.`)
      end = undefined
    }
    const name = row.Type === 'Echoes of War' ? `Echoes of War: ${row.Event}` : row.Event
    const nextPatch = !!patch.end && Date.parse(start) >= Date.parse(patch.end)
    if (!nextPatch && names.some((n) => sameName(n, name))) continue
    const kind = endfieldKind(name, row.Type)
    if ('hidden' in kind) {
      result.log.push(`Hidden: ${name} (${kind.hidden})`)
      continue
    }
    if (kind.unknown) result.problems.push(`${name}: new kind of event, "${kind.unknown}". Shown under in-game limited until it has a rule.`)
    const event: GameEvent = { name, section: kind.section, start }
    if (end) event.end = end
    if (kind.section === 'story') event.stays = true
    if (kind.section === 'resin') event.reward = 'Free Sanity for daily missions'
    if (kind.series) event.series = kind.series
    result.events.push(event)
  }
  return result
}

/** The stages of every cycle, by season, from the wiki's page about Echoes of War. */
export function warStages(text: string): Record<string, string[]> {
  const seasons = [...text.matchAll(/\{\{EoW season\|([^|}]+)\|([^}]*)\}\}/g)]
  return Object.fromEntries(
    seasons.map(([, season, rest]) => [
      season.trim(),
      [1, 2, 3].map((n) => {
        const stages = new RegExp(`cycle${n}\\s*=([^|]*)`).exec(rest)?.[1] ?? ''
        return stages.split(';').map((s) => s.trim()).filter(Boolean).join(', ')
      }),
    ]),
  )
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** On America's clock. */
const serverIso = (ms: number) => `${new Date(ms - 5 * HOUR).toISOString().slice(0, 19)}-05:00`

/**
 * Echoes of War's seasons as their three cycles, each with its own stages. The second and third start 7 and 14 days
 * after the season, at 04:00; the third lasts until the season ends. Worked out from the season's official
 * start, as the wiki's dates for the cycles can be a day off.
 */
export function splitSeasons(events: GameEvent[], stages: Record<string, string[]>, old: GameEvent[]): GameEvent[] {
  return events.flatMap((e) => {
    const season = /^Echoes of War: (Season of (.+))$/.exec(e.name)
    if (!season) return [e]
    // Whichever 04:00 is nearest: a patch opens at 23:00 the evening before in America, mid-patch seasons start at 12:00.
    const first = Math.round((Date.parse(e.start) - 9 * HOUR) / DAY) * DAY + 9 * HOUR
    const starts = [e.start, serverIso(first + 7 * DAY), serverIso(first + 14 * DAY)].filter((s, i) => !i || !e.end || Date.parse(s) < Date.parse(e.end))
    return starts.map((start, i): GameEvent => {
      const name = `Echoes of War: Cycle of ${season[2]} ${'I'.repeat(i + 1)}`
      const end = starts[i + 1] ?? e.end
      const reward = stages[season[1]]?.[i] || old.find((o) => o.name === name)?.reward
      return { name, section: e.section, start, ...(end && { end }), ...(reward && { reward }), series: e.series, hiddenEarly: true }
    })
  })
}

/**
 * Keeps what the sources no longer say: events of the last patch whose shop is still open and, when
 * the wiki couldn't be read, the ends and events that came from it.
 */
export function keepOld(events: GameEvent[], old: GameEvent[], wikiRead: boolean, now: number): GameEvent[] {
  const same = (a: GameEvent, b: GameEvent) => a.name === b.name && Date.parse(a.start) === Date.parse(b.start)
  const filled = wikiRead ? events : events.map((e) => (e.end ? e : (old.find((o) => same(o, e)) ?? e)))
  const kept = old.filter((o) => {
    if (events.some((e) => same(e, o))) return false
    return (!!o.shop && Date.parse(o.shop.end) > now) || (!wikiRead && !!o.end && Date.parse(o.end) > now)
  })
  return [...filled, ...kept]
}
