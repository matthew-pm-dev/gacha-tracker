// Reads and sorts Honkai Impact 3rd's events: the wiki's page per event first, then what only the
// official patch notes have. The rules are explained in docs/EVENTS.md. No fetching here, so
// everything can be tested.
import type { EventSection, GameEvent } from '../../src/games/events/types.ts'
import { field, isoTime, isOver, officialLink, plain, STORY_SERIES, type Sorted, type WikiPage } from './parse.ts'

const DAY = 86_400_000
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** "04:00, DEC 31", which has no year: the first such date from `after` on. */
function noteDate(time: string, month: string, day: string, after: string): string | undefined {
  const m = MONTHS.indexOf(month.slice(0, 3).toUpperCase()) + 1
  if (!m) return undefined
  const at = (year: number) => isoTime(`${year}-${String(m).padStart(2, '0')}-${day.padStart(2, '0')} ${time.padStart(5, '0')}`, '')
  const year = Number(after.slice(0, 4))
  const first = at(year)
  return first && Date.parse(first) < Date.parse(after) - DAY ? at(year + 1) : first
}

/** The end of a "from ~ to" line, in either of the wiki's two styles. */
function endOfLine(line: string, after: string): string | undefined {
  const to = line.split('~').at(-1)!.trim()
  const iso = /^\d{4}-\d\d-\d\d \d\d:\d\d/.exec(to)
  if (iso) return isoTime(iso[0], '')
  const m = /^(\d\d?:\d\d), ([A-Z]{3,4}) (\d\d?)/i.exec(to)
  return m ? noteDate(m[1], m[2], m[3], after) : undefined
}

/** A shop or prize draw that closes after the event: a part of the page with a time of its own. */
function laterShop(text: string, start: string, end: string): GameEvent['shop'] {
  const later = (name: string, line: string) => {
    const until = endOfLine(line, start)
    return until && Date.parse(until) > Date.parse(end) ? { name, end: until } : undefined
  }
  for (const m of text.matchAll(/^==\s*([^=\n]+?)\s*==[ \t]*\n(?:(?!==).*\n)*?===\s*Time\s*===[ \t]*\n+(.*~.*)/gm)) {
    if (/\bTrial\b/.test(m[1])) continue
    const shop = later(m[1].replace(/^Event Shop: /, '').slice(0, 60), m[2])
    if (shop) return shop
  }
  const prizes = /^#?\s*Prize-Claiming Stage: (.*~.*)$/m.exec(text)
  return prizes ? later('Rewards', prizes[1]) : undefined
}

/** The wiki's kinds, which are categories on the page. Many events have none. */
const KINDS: Record<string, EventSection> = {
  'Featured Events': 'limited',
  'Debut Events': 'limited',
  'Miscellaneous Events': 'limited',
  'Bingo Events': 'minor',
  'Puzzle Events': 'minor',
  'Login Bonus Events': 'login',
  'Time Capsule Events': 'shops',
  'Top-up Bonus Events': 'spending',
  'Spending Bonus Events': 'spending',
  "HOMU's Treasury Events": 'spending',
  'Web Events': 'web',
}
/** Modes that come back every few patches and are about a high score. */
const SCORE = /^(Hot on the Trail|Powered Duo|Star-Tempering Clash)\b/
/** Small ones like bingo, which the wiki doesn't tag. */
const MINOR = /^Interstellar Cabbage Patch\b/
/** Rewards for missions elsewhere in the game, with no gameplay of their own. */
const FREE = /(?:During the event, complete|(?:^|[.!}] *)Complete) (?:missions|specific|any|\d)|\bLog in to claim\b/m
/** Outfits won by drawing: banners, not events. */
const OUTFIT_DRAW = /\bOutfit Supply\b|\b10 [^.\n]{0,80}\bSupply drops\b/

const withoutMarkup = (text: string) => text.replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{currency\|([^|}]*)[^}]*\}\}/gi, '$1').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')

export const pageVersion = (page: WikiPage) => field(page.text, 'version')

export function sortHi3Event(page: WikiPage): Sorted {
  const start = isoTime(field(page.text, 'start'), '')
  if (!start) return { problem: `${page.title}: its start time couldn't be read` }
  const end = isoTime(field(page.text, 'end'), '')
  if (end && Date.parse(end) <= Date.parse(start)) return { problem: `${page.title}: it ends before it starts` }

  const kinds = [...page.text.matchAll(/\[\[Category:([^\]|]+? Events)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1]).filter((k) => !/^\d{4} /.test(k))
  const text = withoutMarkup(page.text.replace(/\[\[Category:[^\]]*\]\]/g, ''))
  if (page.title.startsWith('Battle Pass')) return { hidden: 'battle pass' }
  if (!kinds.some((k) => KINDS[k] && k !== 'Debut Events') && OUTFIT_DRAW.test(text)) return { hidden: 'outfit draw' }

  const chapter = kinds.includes('Debut Events') && /\bChapter\b/.test(page.title)
  // Outfits sold for a while, at a fixed price.
  const sale = !chapter && !kinds.some((k) => k !== 'Debut Events') && /^==\s*Price\s*==/m.test(text)
  const known = kinds.find((k) => KINDS[k])
  // Further down, other events mention missions too.
  const intro = text.split(/^==\s*(?:Time|Required)/m)[0]
  const free = FREE.test(intro) || /use this event panel to access/.test(text)
  const section = chapter ? 'story' : sale ? 'shops' : known ? KINDS[known] : SCORE.test(page.title) ? 'modes' : MINOR.test(page.title) ? 'minor' : free ? 'login' : 'limited'
  const rerun = /[/ ]Rerun$/.test(page.title)
  const name = page.title
    .replace(/ \((?:v\d+\.\d+|Event)\)$/, '')
    .replace(/[/ ]Rerun$/, '')
    .replace(chapter || sale ? / Debut$/ : /$^/, '')
    .slice(0, 100)

  const event: GameEvent = { name, section, start }
  if (end) event.end = end
  if (sale) event.reward = 'Outfit'
  if (chapter) event.series = STORY_SERIES
  else if (rerun) event.tag = 'Rerun'
  else if (kinds.includes('Featured Events')) event.tag = 'Featured'
  const shop = end && laterShop(text, start, end)
  if (shop) event.shop = shop
  const link = section === 'web' ? officialLink(...(text.match(/https:\/\/[^\s"'<>\]|}]+/g) ?? [])) : undefined
  if (link) event.link = link
  return { event, unknownGroup: known ? undefined : kinds[0] }
}

export interface Patch {
  version: string
  start: string
  end: string
}
/** One item of the official news feed. */
export interface NewsItem {
  sTitle: string
  sContent: string
  dtStartTime: string
}

export const htmlLines = (html: string) =>
  html
    .replace(/<(br|\/p|\/tr|\/li|\/h\d)[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')
    .replace(/[“”]/g, '"')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

export const latestPatchNotes = (news: NewsItem[]) =>
  news.filter((n) => /Update Announcement$/.test(n.sTitle)).sort((a, b) => b.dtStartTime.localeCompare(a.dtStartTime))[0]

/** From the notes' "Welcome to v9.9: Some Name (OCT 22 ~ DEC 24)!"; the year is there only when it changes. */
export function hi3Patch(lines: string[], posted: string): Patch | undefined {
  for (const l of lines) {
    const m = /^Welcome to v(\d+\.\d+).*\(([A-Z]{3,4}) (\d\d?)(?:, \d{4})? ?~ ?([A-Z]{3,4}) (\d\d?)(?:, \d{4})?\)/i.exec(l)
    if (!m) continue
    // Maintenance ends at 05:00; events stop at 04:00 on the day of the next one.
    const start = noteDate('05:00', m[2], m[3], posted.slice(0, 10))
    const end = start && noteDate('04:00', m[4], m[5], start)
    return start && end ? { version: m[1], start, end } : undefined
  }
  return undefined
}

function noteSection(kind: string): EventSection {
  if (/login|^carnival bonuses/i.test(kind)) return 'login'
  if (/outfit shop/i.test(kind)) return 'shops'
  if (/top-up|spend|event shop/i.test(kind)) return 'spending'
  if (/^bonuses/i.test(kind)) return 'login'
  if (/^web/i.test(kind)) return 'web'
  if (/bingo|puzzle/i.test(kind)) return 'minor'
  return 'limited'
}

/** "From 12:00, OCT 29 to 12:00, NOV 19" or "after the update until 04:00, DEC 24". */
function periodIn(line: string, patch: Patch): { start: string; end: string } | undefined {
  const at = String.raw`(\d\d?:\d\d), ([A-Z]{3,4}) (\d\d?)`
  const both = new RegExp(`\\bfrom ${at} (?:to|until|~) ${at}`, 'i').exec(line)
  if (both) {
    const start = noteDate(both[1], both[2], both[3], patch.start)
    const end = start && noteDate(both[4], both[5], both[6], start)
    return start && end ? { start, end } : undefined
  }
  const until = new RegExp(`\\b(?:until|before) ${at}`, 'i').exec(line)
  const end = until && noteDate(until[1], until[2], until[3], patch.start)
  return end ? { start: patch.start, end } : undefined
}

/** The events in the patch notes' headings. Those only "coming soon" have no start date. */
export function hi3Notes(lines: string[], patch: Patch): GameEvent[] {
  const to = lines.findIndex((l) => /^Game Adjustments/i.test(l))
  const parts: { heading: string; text: string[] }[] = []
  for (const l of to < 0 ? lines : lines.slice(0, to)) {
    if (l.startsWith('★')) parts.push({ heading: l.slice(1).trim(), text: [] })
    else parts.at(-1)?.text.push(l)
  }
  return parts.flatMap(({ heading, text }): GameEvent[] => {
    const m = /^([^:"]*\b(?:Events?|Event Rerun|Main Story|Bonuses|Event Shop|Outfit Shop)\b[^:"]*)(?:: ?| ?(?="))(.+)$/i.exec(heading)
    const kind = m?.[1] ?? heading
    if (/^New\b/.test(kind) || (!m && !/Spend Bonuses$/.test(heading))) return []
    const names = (m ? (/^login events/i.test(kind) ? m[2].split(/, and |, | and (?=[^,]*$)/) : [m[2]]) : [heading]).map((n) => n.replaceAll('"', '').trim().slice(0, 100)).filter(Boolean)
    const dated = text.flatMap((l) => (l.startsWith('*') ? [] : (periodIn(l, patch) ?? [])))
    // These come with the patch; the rest only if the notes say so.
    const live = !text.some((l) => /\bcoming soon\b/i.test(l)) && (/^featured event$|login|bonus|spend|shop/i.test(kind) || text.some((l) => /\bnow live\b|\bbegins?\b|\bis (?:now )?(?:available|open)\b|\bafter the v[\d.]+ update\b/i.test(l)))
    const story = /\bstory\b/i.test(kind)
    return names.map((name, i) => {
      // With several names, the dates only say something if there's one for each.
      const period = dated.length === names.length ? dated[i] : undefined
      const event: GameEvent = { name, section: story ? 'story' : SCORE.test(name) ? 'modes' : MINOR.test(name) ? 'minor' : noteSection(kind), start: period?.start ?? patch.start, end: period?.end ?? patch.end }
      if (story) event.series = STORY_SERIES
      else if (/rerun/i.test(kind)) event.tag = 'Rerun'
      else if (/^featured/i.test(kind)) event.tag = 'Featured'
      if (!period && !live) event.startUnknown = true
      return event
    })
  })
}

/** Start dates in the official "Update Content Preview: v9.9 Events" post, by the event's plain name. */
export function previewStarts(lines: string[], patch: Patch): Map<string, string> {
  const starts = new Map<string, string>()
  for (const sentence of lines.flatMap((l) => l.split(/(?<=[.!]) (?=[A-Z])/))) {
    const date = /\b(?:on|On) ([A-Z]{3,4}) (\d\d?)\b/.exec(sentence)
    const name = /"([^"]+)"/.exec(sentence)?.[1]
    if (!date || !name || !/\b(begins?|released|opens?)\b/.test(sentence)) continue
    // Events that don't come with the patch start at 10:00.
    // Some start in the week or two before the patch.
    const start = noteDate('10:00', date[1], date[2], new Date(Date.parse(patch.start) - 14 * DAY).toISOString())
    if (start) starts.set(plain(name), start.slice(0, 10) === patch.start.slice(0, 10) ? patch.start : start)
  }
  return starts
}

/** What the notes list but the wiki doesn't have yet. */
export function notesOnly(listed: GameEvent[], pages: WikiPage[], patch: Patch, starts: Map<string, string>): GameEvent[] {
  const recent = pages.filter((p) => Date.parse(isoTime(field(p.text, 'start'), '') ?? '') >= Date.parse(patch.start) - 14 * DAY)
  const onWiki = (e: GameEvent) => {
    const name = plain(e.name)
    // A chapter's page is called "Part 2 Chapter XV Debut"; its name is in the text.
    const chapter = plain(e.name.split(': ').at(-1)!)
    return recent.some((p) => {
      const title = plain(p.title.replace(/ \(v\d+\.\d+\)$/, '').replace(/[/ ]Rerun$/, ''))
      return title === name || title.startsWith(`${name} `) || name.startsWith(`${title} `) || (e.section === 'story' && /\[\[Category:Debut Events/.test(p.text) && ` ${plain(p.text)} `.includes(` ${chapter} `))
    })
  }
  return listed
    .filter((e) => !onWiki(e))
    .map((e) => {
      const start = e.startUnknown && starts.get(plain(e.name))
      if (!start) return e
      const { startUnknown: _, ...known } = e
      return { ...known, start }
    })
}

/**
 * Only the wiki's newest pages are read, so an event can drop out of them when many old pages are
 * edited at once. It stays until it's over.
 */
export function keepUnread(events: GameEvent[], old: GameEvent[], pages: WikiPage[], now: number): GameEvent[] {
  const read = pages.flatMap((p) => {
    const s = sortHi3Event(p)
    return 'event' in s ? [plain(s.event.name)] : [plain(p.title)]
  })
  return old.filter((o) => !o.startUnknown && !isOver(o, now) && !read.includes(plain(o.name)) && !events.some((e) => plain(e.name) === plain(o.name)))
}
