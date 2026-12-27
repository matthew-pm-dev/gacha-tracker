// Sorts Honkai: Star Rail's events. The rules are explained in docs/EVENTS.md. The official patch
// notes are the main list; the wiki adds what they leave out.
import type { Round } from '../../src/games/events/rounds.ts'
import type { EventSection, GameEvent } from '../../src/games/events/types.ts'
import { noteTime } from './notes.ts'
import { field, isoTime, officialLink, patchZone, plain, STORY_SERIES, type Sorted, type WikiPage } from './parse.ts'

/** Tags that need no rule of their own. */
const KNOWN_TAGS = new Set(['In-Game', 'Login', 'Store', 'Web', 'Collaboration'])
const DROPS: [RegExp, string][] = [
  [/^Planar Fissure/, 'Planar Ornament'],
  [/^Garden of Plenty/, 'Calyx'],
  [/^Realm of the Strange/, 'Cavern of Corrosion relic'],
]
const FREE_CHARACTER = /5-star (?:collaboration )?\[*character\]* (?:\{\{Character Intro\|)?([^({}|,.]+?)(?:\}\}| \()( or |[^.]{0,60}\) or )?/i

type Kind = { hidden: string } | { section: EventSection; extra?: string; series?: string; lowPriority?: boolean; unknown?: string }

/** Where an event goes, from its name, the wiki's tags and whatever text there is. */
export function kindOf(name: string, tags: string[], text: string): Kind {
  const has = (tag: string) => tags.includes(tag)
  if (has('Nameless Honor') || /^Nameless Honor/.test(name)) return { hidden: 'battle pass' }
  if (has('Aptitude Showcase') || has('Character Trial') || /^Aptitude Showcase|Novaflare/.test(name)) return { hidden: 'character trial' }
  if (tags[0] === 'Cyclical Extrapolation') return { hidden: 'part of the weekly points' }
  if (tags[0] === 'Collaboration') return { hidden: 'collaboration overview' }
  if (/^Fashion Guide of the Cosmos/.test(name)) return { hidden: 'outfit sale' }
  if (/^Cosmic Aesthetics/.test(name)) return { hidden: 'outfit draws' }

  if (tags[0] === 'Web') {
    if (has('Login')) return { hidden: 'HoYoLAB check-in' }
    if (/social media/i.test(text)) return { hidden: 'social media' }
    return /returnee|returning/i.test(text) ? { section: 'web', lowPriority: true, series: name } : { section: 'web' }
  }

  const drop = DROPS.find(([pattern]) => pattern.test(name))
  if (drop) return { section: 'resin', extra: `${/300%/.test(name) ? 'Triple' : 'Double'} ${drop[1]} rewards` }
  if (/extra Trailblaze Power/i.test(text)) return { section: 'resin', extra: `${/Trailblaze Power ×(\d+) daily/.exec(text)?.[1] ?? 'Extra'} Trailblaze Power a day` }
  if (/consuming \[*Trailblaze Power/i.test(text)) return { section: 'resin', extra: 'For using Trailblaze Power' }

  if (/accumulat\w+ \[*Oneiric Shard/i.test(text)) return { section: 'spending', extra: 'For topping up' }
  if (/(?:spend a total of|consum\w+)[^.\n]{0,80}Star Rail Special Pass|after obtaining [^.\n]{0,60} via Warps/i.test(text)) return { section: 'spending', extra: 'For pulling' }
  if (has('Store')) return { section: 'spending' }

  if (/log in to the game to claim/i.test(text)) {
    const [, who, choice] = FREE_CHARACTER.exec(text) ?? []
    return { section: 'login', extra: who && !choice ? `Free 5★: ${who.trim()}` : 'Free 5★ of your choice' }
  }
  if (has('Login') || /^Gift of Odyssey|^Grab Your Opening Gifts/.test(name) || /\blog in every day\b|when logging into the game/i.test(text)) return { section: 'login' }
  return { section: 'limited', unknown: tags.find((t) => !KNOWN_TAGS.has(t)) }
}

/** The amounts in the page's reward box. */
function rewards(text: string): string {
  const amount = (id: string) => Number(new RegExp(`^\\s*\\|\\s*${id}\\s*=\\s*([\\d,]+)`, 'm').exec(text)?.[1].replaceAll(',', '') ?? 0)
  return [amountText('Star Rail Special Pass', amount('Star Rail Special Pass')), amountText('Stellar Jade', amount('Stellar Jade'))].filter(Boolean).join(', ')
}
const amountText = (name: string, n: number) => (n ? `${n.toLocaleString('en-CA')} ${name}${name.endsWith('Pass') && n > 1 ? 'es' : ''}` : '')

const cleanName = (name: string) => name.replace(/[ /]\d{4}-\d\d-\d\d$/, '').slice(0, 100)
/** The wiki sometimes writes "3:59:". */
const tidyTime = (time: string) => time.replace(/ (\d):/, ' 0$1:').replace(/:$/, '')
const tagsOf = (box: string) => ['type', 'type2', 'type3', 'group', 'group2'].map((f) => field(box, f)).filter(Boolean)
const uncomment = (text: string) => text.replace(/<!--[\s\S]*?-->/g, '')

const SEASON = /^(Currency Wars|Divergent Universe): ([^/]+)$/

export function sortHsrEvent(page: WikiPage): Sorted {
  const text = uncomment(page.text)
  if (!/\{\{Event\s*\n/.test(text)) return { problem: `${page.title}: no event box on its wiki page` }
  if (/\bConcert\b/.test(page.title)) return { hidden: 'stream' }
  if (SEASON.test(page.title)) return { hidden: 'a season, handled separately' }
  const name = cleanName(field(text, 'name') || page.title)
  const kind = kindOf(name, tagsOf(text), text)
  if ('hidden' in kind) return kind
  const endField = field(text, 'time_end')
  if (endField === 'none') return { hidden: 'permanent' }
  const start = isoTime(tidyTime(field(text, 'time_start')), field(text, 'time_start_offset'))
  if (!start) return { problem: `${page.title}: its start time couldn't be read` }
  const end = isoTime(tidyTime(endField), field(text, 'time_end_offset') || patchZone(endField))
  if (end && Date.parse(end) <= Date.parse(start)) return { problem: `${page.title}: it ends before it starts` }

  const event: GameEvent = { name, section: kind.section, start }
  if (end) event.end = end
  const plainKind = kind.section === 'resin' || kind.section === 'spending' || kind.lowPriority
  const reward = [kind.extra, plainKind ? '' : rewards(text)].filter(Boolean).join(', ')
  if (reward) event.reward = reward
  if (kind.lowPriority) event.lowPriority = true
  const link = officialLink(...(kind.section === 'web' ? [field(text, 'link2')] : []), field(text, 'link'))
  if (link) event.link = link
  if (kind.series) event.series = kind.series
  return { event, unknownGroup: kind.unknown }
}

/**
 * The patch notes as lines, with every time written like "2030/03/01 04:00 (server time)". On the
 * notice board only a hidden tag says which clock is meant: t_lc is the server's, t_gl is Asia's.
 */
export function noteLines(html: string): string[] {
  const unescape = (t: string) => t.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&')
  return unescape(
    unescape(html)
      .replace(/<t class="t_(lc|gl)"[^>]*>\s*(\d{4}\/\d\d\/\d\d \d\d:\d\d)(?::\d\d)?\s*<\/t>/g, (_, zone, time) => `${time} (${zone === 'lc' ? 'server time' : 'UTC+8'})`)
      .replace(/<\/(?:p|h\d|li|tr|div)>|<br[^>]*>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replaceAll(/[“”]/g, '"')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

export interface Patch {
  version: string
  start: string
  end: string
}

const TIME = /(\d{4}\/\d\d\/\d\d \d\d:\d\d)(?::\d\d)? \((server time|UTC[+-]\d+)\)/
/** One side of a period: a time, or words about a version. */
function moment(text: string, patch: Patch): string | undefined {
  const t = TIME.exec(text)
  if (t) return noteTime(t[1], t[2])
  const version = /Version (\d+\.\d+)/.exec(text)?.[1]
  if (version !== patch.version) return undefined
  return /\bend of\b|\bends\b/i.test(text) ? patch.end : /^after\b/i.test(text.trim()) ? patch.start : undefined
}
function period(text: string, patch: Patch): { start?: string; end?: string; open: boolean } {
  if (new RegExp(`^During Version ${patch.version.replace('.', '\\.')}`, 'i').test(text)) return { start: patch.start, end: patch.end, open: false }
  const [from, to] = text.split(/ [–—-] /)
  // "2030/03/01 04:00 – 2030/03/11 03:59 (server time)": the zone counts for both.
  const zone = to && / \((?:server time|UTC[+-]\d+)\)/.exec(to)?.[0]
  const start = zone && !from.includes('(') && /\d{4}\//.test(from) ? `${from}${zone}` : from
  return { start: moment(start, patch), end: to && moment(to, patch), open: !to }
}

export interface NoteEvent {
  name: string
  text: string
  start?: string
  end?: string
  /** Has a start but no end at all: here to stay. */
  permanent?: boolean
}

const key = (name: string) => plain(name.replaceAll('&', ' and '))

/** The "■" entries under a numbered heading, each with its lines. */
function entriesUnder(lines: string[], heading: RegExp): NoteEvent[] {
  const from = lines.findIndex((l) => heading.test(l))
  if (from < 0) return []
  const length = lines.slice(from + 1).findIndex((l) => /^\d+\. /.test(l))
  const events: NoteEvent[] = []
  for (const line of lines.slice(from + 1, length < 0 ? undefined : from + 1 + length)) {
    if (line.startsWith('■')) events.push({ name: line.slice(1).trim(), text: '' })
    else if (events.length) events.at(-1)!.text += `${line}\n`
  }
  return events
}

const AVAILABLE = /^(?:Event Period|Availability|Availability Period|Claim Period): (.*)$/m

/**
 * The patch's main story: its Trailblaze Missions, or the Continuances (side stories) of a patch without any.
 * They stay for good, so they end with the patch only to keep up with it.
 */
export function storyInNotes(lines: string[], patch: Patch): GameEvent[] {
  const quests = entriesUnder(lines, /^\d+\. New Stor(?:y|ies)$/).flatMap(({ name, text }) => {
    // "Planarcadia — A Title" or "Planarcadia" - "A Title": the place, then the quest.
    const [, kind, title] = /^Trailblaze (Mission|Continuance) "(.+)"$/.exec(name) ?? []
    if (!title) return []
    const after = TIME.exec(AVAILABLE.exec(text)?.[1] ?? '')
    const start = (after && noteTime(after[1], after[2])) || patch.start
    return [{ kind, event: { name: title.replace(/^[^"]*?"? [–—-] "?/, ''), section: 'story', start, end: patch.end, stays: true, series: STORY_SERIES } satisfies GameEvent }]
  })
  const main = quests.filter((q) => q.kind === 'Mission')
  return (main.length ? main : quests).map((q) => q.event)
}

/** What's listed under "New Events". Parts of an event ("X: Y" after "X") are folded into it. */
export function notesEvents(lines: string[], patch: Patch): NoteEvent[] {
  const events = entriesUnder(lines, /^\d+\. New Events?$/)
  const result: NoteEvent[] = []
  for (const e of events) {
    const text = AVAILABLE.exec(e.text)?.[1]
    const p = text ? period(text, patch) : undefined
    const parent = result.find((r) => e.name.startsWith(`${r.name}: `))
    const target = parent ?? e
    if (p && !target.start) {
      target.start = p.start
      target.end = p.end
      target.permanent = p.open
    }
    if (!parent) result.push(e)
  }
  return result
}

/**
 * The patch notes' events with the wiki's: dates and kind from the notes, rewards and links from the
 * wiki. What only the wiki has stays, unless the notes list it as part of another event.
 */
export function mergeNotes(notes: NoteEvent[], events: GameEvent[], pages: WikiPage[], now: number): { events: GameEvent[]; log: string[] } {
  const log: string[] = []
  const left = new Map(events.map((e) => [key(e.name), e]))
  const merged: GameEvent[] = []
  for (const n of notes) {
    const id = key(n.name)
    const onWiki = left.get(id)
    left.delete(id)
    const page = pages.find((p) => key(cleanName(field(p.text, 'name') || p.title)) === id)
    const kind = kindOf(n.name, page ? tagsOf(uncomment(page.text)) : [], `${n.text}\n${page ? uncomment(page.text) : ''}`)
    if ('hidden' in kind || n.permanent) {
      log.push(`Hidden: ${n.name} (${'hidden' in kind ? kind.hidden : 'permanent'})`)
      continue
    }
    for (const e of [...left.values()]) if (new RegExp(`^"${e.name.replace(/[^\w ]/g, '.')}":`, 'm').test(n.text)) left.delete(key(e.name))
    const start = n.start ?? onWiki?.start
    if (!start) {
      log.push(`Left out: ${n.name} (no dates in the patch notes or on the wiki)`)
      continue
    }
    const end = n.end ?? onWiki?.end
    if (end && Date.parse(end) <= now) continue
    const event: GameEvent = { name: n.name, section: kind.section, start }
    if (end) event.end = end
    const reward = onWiki?.reward ?? kind.extra
    if (reward) event.reward = reward
    if (onWiki?.link) event.link = onWiki.link
    merged.push(event)
  }
  return { events: [...merged, ...left.values()], log }
}

const MODES = ['Apocalyptic Shadow', 'Memory of Chaos', 'Pure Fiction', "Isee's Odyssey"]
const HOUR = 3_600_000
/** 03:59 or 03:59:59 means the next hour. */
const fullHour = (time: string) => new Date(Math.ceil(Date.parse(time) / HOUR) * HOUR).toISOString()

/** The end game rounds in the notes, each a line with its name and then one with its dates. */
export function roundsInNotes(lines: string[], patch: Patch): { rounds: Round[]; unknown: string[] } {
  const rounds: Round[] = []
  const unknown: string[] = []
  lines.forEach((line, i) => {
    const title = /^[●•*]?\s*([A-Z][\w'’ ]{3,40}): \S/.exec(line)?.[1].replace('’', "'")
    const dates = lines[i + 1] ?? ''
    if (!title || !/^(?:\d{4}\/|After the Version)/.test(dates)) return
    const { start, end } = period(dates, patch)
    if (!start || !end) return
    if (MODES.includes(title)) rounds.push({ name: title, start: fullHour(start), end: fullHour(end) })
    else unknown.push(title)
  })
  return { rounds, unknown }
}

/** "This Period's Theme" of Anomaly Arbitration, which changes with every patch. */
export const arbitrationTheme = (lines: string[]) => lines.map((l) => /"Anomaly Arbitration: ([^"]+)"/.exec(l)?.[1]).find(Boolean)

/** HoYoLAB's event calendar, through a site that shares it. */
export interface HsrCalendar {
  events?: { name: string; special_reward?: { name: string; amount: number } | null }[]
  challenges?: { type_name: string; start_time: number | null; end_time: number | null }[]
}
const CHALLENGES: Record<string, string> = { ChallengeTypeBoss: 'Apocalyptic Shadow', ChallengeTypeChasm: 'Memory of Chaos', ChallengeTypeStory: 'Pure Fiction' }

/** Its times are Europe's, and the same clock time counts on every server. */
export function roundsOnHsrCalendar(calendar: HsrCalendar): Round[] {
  const server = (seconds: number) => fullHour(new Date((seconds + 3600) * 1000).toISOString().replace(/\.000Z$/, '-05:00'))
  return (calendar.challenges ?? []).flatMap((c) =>
    CHALLENGES[c.type_name] && c.start_time && c.end_time ? [{ name: CHALLENGES[c.type_name], start: server(c.start_time), end: server(c.end_time) }] : [],
  )
}

/** The rounds to save: the last three of each mode. The best source comes first. */
export function mergeRounds(...sources: Round[][]): Round[] {
  const WEEK = 7 * 24 * HOUR
  const all: Round[] = []
  for (const r of sources.flat()) if (!all.some((a) => a.name === r.name && Math.abs(Date.parse(a.start) - Date.parse(r.start)) < 2 * WEEK)) all.push(r)
  const newest = (a: Round, b: Round) => Date.parse(b.start) - Date.parse(a.start)
  return MODES.flatMap((m) => all.filter((r) => r.name === m).sort(newest).slice(0, 3).reverse())
}

/** Fills in rewards from the calendar, which can call an event by its story: that's named in the event's notes. */
export function addHsrRewards(events: GameEvent[], calendar: HsrCalendar, notes: NoteEvent[], old: GameEvent[]): GameEvent[] {
  return events.map((e) => {
    if (e.reward || e.lowPriority) return e
    const text = notes.find((n) => n.name === e.name)?.text ?? ''
    const listed = (calendar.events ?? []).filter((c) => c.special_reward?.amount)
    const match = listed.find((c) => key(c.name) === key(e.name)) ?? listed.find((c) => text.includes(`"${c.name}"`) || text.includes(`"${c.name}."`))
    const reward = match ? amountText(match.special_reward!.name, match.special_reward!.amount) : old.find((o) => o.name === e.name && o.start === e.start)?.reward
    return reward ? { ...e, reward } : e
  })
}

/** The running seasons of Currency Wars and Divergent Universe, from their wiki pages. */
export function hsrSeasons(pages: WikiPage[], patch: Patch, old: GameEvent[], now: number): GameEvent[] {
  return ['Currency Wars', 'Divergent Universe'].flatMap((name) => {
    const seasons = pages.flatMap((p) => {
      const m = SEASON.exec(p.title)
      const text = uncomment(p.text)
      const start = isoTime(tidyTime(field(text, 'time_start')), field(text, 'time_start_offset'))
      const end = isoTime(tidyTime(field(text, 'time_end')), field(text, 'time_end_offset'))
      return m?.[1] === name && start && Date.parse(start) <= now && !(end && Date.parse(end) <= now) ? [{ season: m[2], start, end }] : []
    })
    const s = seasons.sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0]
    if (!s) return old.filter((e) => e.section === 'seasonal' && e.name === name)
    // Currency Wars gets something new every patch, so it's done per patch.
    const dates = name === 'Currency Wars' ? { start: patch.start, end: s.end ?? patch.end } : { start: s.start, ...(s.end ? { end: s.end } : {}) }
    return [{ name, section: 'seasonal' as const, ...dates, reward: s.season }]
  })
}
