// Sorts Zenless Zone Zero's events. The rules are explained in docs/EVENTS.md.
import type { EventSection, GameEvent, MovedReset } from '../../src/games/events/types.ts'
import { field, isoTime, officialLink, patchZone, plain, type Notice, type Sorted, type WikiPage } from './parse.ts'

/** Tags of ordinary limited events. A new one is shown there too, and reported. */
const LIMITED = new Set([
  '',
  '141',
  'Anniversary',
  'Cinema',
  'Combat',
  'Combat Bangboo Certification',
  'Daily Exchange',
  "Eous's Adventure",
  'Flagship',
  'Golden Mecha',
  'Photography',
  'Puzzle',
  'Recommendation',
  'Rhythm',
  'Snap!',
  'Social Media',
  'TV Schedule',
  'Virtual Battle',
])
/** The last versions of modes that aren't updated any more. A new version has another name, and shows. */
const DEFUNCT = /Tidal Wave|Myriad Endgame/
const DROPS: [RegExp, string][] = [
  [/Combat Simulation|Combat Training/, 'Combat Simulation'],
  [/Area Patrol|Extensive Patrol/, 'Area Patrol'],
  [/Routine Cleanup|Special Cleanup/, 'Routine Cleanup'],
]
/** Worth naming in a reward line, with what the app calls them. */
const REWARDS: [string, string, string][] = [
  ['Encrypted Master Tape', 'Encrypted Master Tape', 'Encrypted Master Tapes'],
  ['Polychrome', 'Polychrome', 'Polychromes'],
  ['Boopon', 'Boopon', 'Boopons'],
]

/** The amounts in the page's reward box. Log-in events have so few that the first ones in the text will do too. */
function rewards(text: string, inText: boolean): string[] {
  return REWARDS.flatMap(([id, one, many]) => {
    const amount =
      new RegExp(`^\\s*\\|\\s*${id}\\s*=\\s*([\\d,]+)`, 'm').exec(text)?.[1] ??
      (inText ? new RegExp(`${id}(?:\\]\\]s?)?(?:\\|x=|\\s*[×x]\\s?)([\\d,]+)`).exec(text)?.[1] : undefined)
    const n = Number(amount?.replaceAll(',', '') ?? 0)
    return n ? [`${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`] : []
  })
}

export function sortZzzEvent(page: WikiPage): Sorted {
  const text = page.text.replace(/<!--[\s\S]*?-->/g, '')
  const box = /\{\{Event Infobox\s*\n([\s\S]*?)\n\}\}/.exec(text)?.[1]
  if (!box) return { problem: `${page.title}: no event box on its wiki page` }
  const name = (field(box, 'name') || page.title)
    .replaceAll(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/[ /]\d{4}-\d\d?-\d\d?$/, '')
    .slice(0, 100)
  const type = field(box, 'type')
  const types = [type, field(box, 'type2'), field(box, 'type3')]
  const group = field(box, 'group')
  const endField = field(box, 'time_end')
  const titled = `${page.title} ${name}`

  if (endField === 'none' || group === 'Permanent') return { hidden: 'permanent' }
  if (/^New Eridu City Fund/.test(name)) return { hidden: 'battle pass' }
  if (types.includes('Audition Stage') || group === 'Potential Hypothesis') return { hidden: 'agent trial' }
  if (types.includes('Collaboration')) return { hidden: 'collaboration overview' }
  if (group === 'Sub') return { hidden: 'part of another event' }
  if (group.startsWith('Enigma of the Labyrinth')) return { hidden: 'weekly content, read from the patch notes' }
  if (/^(Shiyu Defense|Deadly Assault)/.test(page.title)) return { hidden: 'on a fixed cycle' }
  if (DEFUNCT.test(titled)) return { hidden: 'mode without updates' }
  if (types.includes('Social Media')) return { hidden: 'social media' }
  if (/^(Silver Blade Unleashed|Shark Frenzy)$/.test(name)) return { hidden: 'agent upgrade' }

  let section: EventSection = 'limited'
  let lowPriority = false
  let extra = ''
  let series: string | undefined
  let unknownGroup: string | undefined
  if (type === 'Web' || group === 'Assembly Commission' || group === 'Pre-Registration & Returning') {
    section = 'web'
    lowPriority = /Return to Ridu/.test(name)
    if (lowPriority) series = 'Return to Ridu'
  } else if (group === 'Outpost Battlefront' || /^(Endless Tower|Battle Trial)/.test(name)) section = 'seasonal'
  else if (group === 'Region Exploration') section = 'seasonal'
  else if (/^(Double|Triple) Drops$/.test(group)) {
    section = 'resin'
    extra = `${group.split(' ')[0]} ${DROPS.find(([pattern]) => pattern.test(name))?.[1] ?? ''} rewards`.replace('  ', ' ')
  } else if (group === 'Check-In' || group === 'Special Visitor' || (group === 'Anniversary' && /\blog in to claim\b/i.test(text))) {
    section = 'login'
    const agent = /limited S-Rank (?:\[\[)?Agent(?:\]\])? \[\[(?:[^\]|]*\|)?([^\]]+)\]\]/.exec(text)?.[1]
    if (agent) extra = `Free S-Rank: ${agent}`
    else if (/limited S-Rank (?:\[\[)?Agent(?:\]\])? of (?:your )?choice/.test(text)) extra = 'Free S-Rank of your choice'
  } else if (/purchasing \[*Monochrome/i.test(text)) {
    section = 'spending'
    extra = 'For topping up'
  } else if (/spend a specified number of \[*Encrypted Master Tape/i.test(text)) {
    section = 'spending'
    extra = 'For pulling'
  } else if (!LIMITED.has(group)) unknownGroup = group

  // Some web events only have a day.
  const startField = field(box, 'time_start').replace(/^(\d{4}-\d\d-\d\d)$/, '$1 00:00')
  const start = isoTime(startField, field(box, 'time_start_offset'))
  if (!start) return { problem: `${page.title}: its start time couldn't be read` }
  // The wiki sometimes forgets to say that the patch's end is in Asia's time.
  const end = isoTime(endField.replace(/^(\d{4}-\d\d-\d\d)$/, '$1 23:59'), field(box, 'time_end_offset') || patchZone(endField))
  if (end && Date.parse(end) <= Date.parse(start)) return { problem: `${page.title}: it ends before it starts` }

  // Invite events have a box per part, so no single amount is right.
  const reward = [extra, ...(section === 'spending' || section === 'resin' || lowPriority ? [] : rewards(text, section === 'login'))].filter(Boolean).join(', ')
  const link = section === 'web' ? officialLink(field(box, 'link2'), field(box, 'link')) : officialLink(field(box, 'link'))
  const event: GameEvent = { name, section, start }
  if (end) event.end = end
  if (reward) event.reward = reward
  if (lowPriority) event.lowPriority = true
  if (link) event.link = link
  if (series) event.series = series
  return { event, unknownGroup }
}

/** Readable text from a notice's HTML, which arrives escaped. */
export function noticeText(html: string): string {
  const unescape = (t: string) => t.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&')
  return unescape(unescape(html).replace(/<[^>]+>/g, ' ')).replaceAll(/[“”]/g, '"').replace(/\s+/g, ' ')
}

/** "2030/03/01 04:00" with "server time" or "UTC+8", as an ISO time. */
const noteTime = (time: string, zone: string) => isoTime(time.replaceAll('/', '-'), /server/.test(zone) ? '' : zone)
const TIME = String.raw`(\d{4}/\d\d/\d\d \d\d:\d\d) \((server time|UTC[+-]\d+)\)`

export const patchNotes = (notices: Notice[], now: number) =>
  notices
    .filter((n) => /^Version .* Update Details$/.test(n.subtitle) && n.start_time)
    .map((n) => ({ id: n.ann_id, ...patchDates(n) }))
    .filter((p) => Date.parse(p.start) <= now)
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0]

/**
 * A patch goes from maintenance to maintenance, 06:00 in Asia, and opens when it's over, at 11:00.
 * Genshin's board gives such times in any server's time, so only the day is used.
 */
function patchDates(n: Notice): { start: string; end: string } {
  const day = (time: string) => new Date(Date.parse(`${time.replace(' ', 'T')}Z`) + (Number(time.slice(11, 13)) < 12 ? 0 : 86_400_000)).toISOString().slice(0, 10)
  return { start: `${day(n.start_time!)}T11:00:00+08:00`, end: `${day(n.end_time)}T05:59:59+08:00` }
}

/**
 * Enigma of the Labyrinth ("Operation Bagel"): each patch is a season, and most seasons bring a side
 * mode with weekly and season missions. The patch notes name it in one of two ways.
 */
export function enigmaSeason(patch: { start: string; end: string }, notes: string, phases: number): GameEvent[] {
  const own = /▶ Enigma of the Labyrinth: ([^•▶]{1,60}?) [•▶]([^▶]*)/.exec(notes)
  const season = own?.[1]
  const reward = !season || season.startsWith('Operation Bagel') ? (season ?? 'Operation Bagel') : `Operation Bagel: ${season}`
  const rows: GameEvent[] = [{ name: 'Season commissions', section: 'seasonal', start: patch.start, end: patch.end, reward, phases }]

  const dated = new RegExp(`Enigma of the Labyrinth: ([^•▶]{1,60}?) Event Duration: [^•▶]{0,80}?[–—-] ${TIME}`).exec(notes)
  const side = dated?.[1] ?? /Adds the new "([^"]{1,60})" themed event/.exec(own?.[2] ?? '')?.[1]
  if (side) rows.push({ name: `${side}: season missions`, section: 'seasonal', start: patch.start, end: (dated && noteTime(dated[2], dated[3])) || patch.end, series: side })
  return rows
}

/** The number of phases on the wiki's page about the current season, or 0. */
export function seasonPhases(text: string): number {
  const current = /==\s*Current Season\s*==([\s\S]*?)(?:\n==[^=]|$)/.exec(text)?.[1] ?? ''
  return current.match(/^===\s*Phase [IVX]+\s*===/gm)?.length ?? 0
}

export interface Cycle {
  name: string
  days: number
  from: string
}
/** When a source says a round ends, or the next begins. The best source comes first. */
export interface RoundEnd {
  name: string
  /** Which reset is meant: when it was due, or when the round before it started. Else the closest one. */
  due?: string
  start?: string
  end: string
}

/** What the patch notes say about resets that aren't on schedule. */
export function movedInNotes(notes: string): RoundEnd[] {
  const ends = [...notes.matchAll(new RegExp(`end time for (Shiyu Defense|Deadly Assault)[^※]{0,80}? adjusted from ${TIME} to ${TIME}`, 'g'))].flatMap((m) => {
    const [due, end] = [noteTime(m[2], m[3]), noteTime(m[4], m[5])]
    return due && end ? [{ name: m[1], due, end }] : []
  })
  const starts = [...notes.matchAll(new RegExp(`(Shiyu Defense|Deadly Assault) will be updated on ${TIME}`, 'g'))].flatMap((m) => {
    const end = noteTime(m[2], m[3])
    return end ? [{ name: m[1], end }] : []
  })
  return [...ends, ...starts]
}

/** The wiki's pages for single rounds. */
export function roundsOnWiki(pages: WikiPage[]): RoundEnd[] {
  return pages.flatMap((p) => {
    const name = /^(Shiyu Defense|Deadly Assault)\b.*\/\d{4}-/.exec(p.title)?.[1]
    const time = field(p.text, 'time_end')
    const start = isoTime(field(p.text, 'time_start'), field(p.text, 'time_start_offset'))
    const end = isoTime(time, field(p.text, 'time_end_offset') || patchZone(time))
    return name && start && end ? [{ name, start, end }] : []
  })
}

const HOUR = 3_600_000
/**
 * The resets that aren't on schedule. A source counts when it's more than an hour and at most a week
 * off. A saved one goes when a source has that reset back on schedule before it's due.
 */
export function movedResets(cycles: Cycle[], saved: MovedReset[], ends: RoundEnd[], now: number): MovedReset[] {
  const result = new Map(saved.map((m) => [`${m.name} ${Date.parse(m.from)}`, m]))
  const settled = new Set<string>()
  const onTime = new Set<string>()
  for (const e of ends) {
    const cycle = cycles.find((c) => c.name === e.name)
    if (!cycle) continue
    const length = cycle.days * 24 * HOUR
    const first = Date.parse(cycle.from)
    const closest = (time: string) => first + length * Math.round((Date.parse(time) - first) / length)
    // An end is given as 03:59 or 03:59:59.
    const end = Math.ceil(Date.parse(e.end) / HOUR) * HOUR
    const due = e.due ? closest(e.due) : e.start ? closest(e.start) + length : closest(e.end)
    const key = `${e.name} ${due}`
    const off = Math.abs(end - due)
    if (off <= HOUR) onTime.add(key)
    else if (off <= 7 * 24 * HOUR && !settled.has(key)) {
      settled.add(key)
      result.set(key, { name: e.name, from: new Date(due).toISOString(), to: new Date(end).toISOString() })
    }
  }
  for (const key of onTime) if (!settled.has(key) && Number(key.split(' ').at(-1)) > now) result.delete(key)
  return [...result.values()].sort((a, b) => Date.parse(a.from) - Date.parse(b.from))
}

/** HoYoLAB's event calendar, through a site that shares it. */
export interface Calendar {
  events?: { name: string; polychrome?: number | null }[]
  challenges?: { name: string; start_time: number | null; end_time: number | null }[]
}

/** Its round ends. They're Asia's, and the same clock time counts on every server. */
export function roundsOnCalendar(calendar: Calendar): RoundEnd[] {
  const server = (seconds: number) => new Date((seconds + 8 * 3600) * 1000).toISOString().replace(/\.000Z$/, '-05:00')
  return (calendar.challenges ?? []).flatMap((c) => (c.start_time && c.end_time ? [{ name: c.name, start: server(c.start_time), end: server(c.end_time) }] : []))
}

/** Fills in Polychrome amounts the wiki doesn't have. An amount found earlier stays when the calendar can't be read. */
export function addRewards(events: GameEvent[], calendar: Calendar, old: GameEvent[]): GameEvent[] {
  const amounts = new Map((calendar.events ?? []).map((e) => [plain(e.name), e.polychrome ?? 0]))
  return events.map((e) => {
    if (e.reward || e.lowPriority) return e
    const n = amounts.get(plain(e.name))
    const reward = n ? `${n.toLocaleString('en-CA')} Polychromes` : old.find((o) => o.name === e.name && o.start === e.start)?.reward
    return reward ? { ...e, reward } : e
  })
}
