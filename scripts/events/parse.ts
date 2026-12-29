// Reads events from the wiki's pages, and sorts Genshin's (ZZZ's rules are in zzz.ts). The rules are explained in
// docs/EVENTS.md. No fetching here, so everything can be tested.
import type { EventSection, GameEvent } from '../../src/games/events/types.ts'

export interface WikiPage {
  title: string
  text: string
}
export interface Notice {
  ann_id?: number
  title: string
  subtitle: string
  start_time?: string
  end_time: string
}

const SERVER = '-05:00' // America's clock, all year
const HOUR = 3_600_000

const HIDDEN = new Set([
  'Battle Pass',
  'Miliastra Pass',
  'Miliastra Wonderland',
  'Test Run',
  "The Forge Realm's Temper",
  'Heated Battle Mode',
  'To Temper Thyself and Journey Far',
  'Submission',
  'Repertoire of Myriad Melodies Update',
  'Sub',
  'Indefinite',
  'Discount',
  'Mail',
])
const LIMITED = new Set(['', 'Flagship', 'Co-Op', 'Kamera', 'Login'])
const PICK_5 = 'Anniversary 5-Star Character Selection'
const RESIN: [RegExp, string][] = [
  [/^Overflowing Favor/, 'Double artifact domain rewards'],
  [/^Overflowing Abundance/, 'Double talent and weapon domain rewards'],
  [/^Ley Line Overflow/, 'Double Ley Line Outcrop rewards'],
  [/^Overflowing /, 'Double rewards'],
]

/** Page titles under these headings on the wiki's Event page. */
export function listedEvents(html: string, headings = ['Current', 'Upcoming']): string[] {
  const parts = headings.map((id) => {
    const from = html.indexOf(`id="${id}"`)
    if (from < 0) return ''
    const to = html.indexOf('</table>', from)
    return html.slice(from, to < 0 ? undefined : to)
  })
  const titles = parts.flatMap((part) =>
    part.split('<tr>').flatMap((row) => {
      const link = /<a href="\/wiki\/([^"#?]+)"/.exec(row)?.[1]
      return link ? [decodeURIComponent(link.replaceAll('&amp;', '&').replaceAll('&#39;', "'")).replaceAll('_', ' ')] : []
    }),
  )
  return [...new Set(titles)]
}

export const field = (text: string, name: string) => (new RegExp(`^\\|[ \\t]*${name}[ \\t]*=[ \\t]*(.*)$`, 'm').exec(text)?.[1] ?? '').trim()

/** "2030-03-01 10:00:00" with its offset ("GMT+8"; none = server time), as an ISO time. */
export function isoTime(time: string, offset: string): string | undefined {
  const t = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)(:\d\d)?$/.exec(time)
  if (!t) return undefined
  const o = /^(?:GMT|UTC)([+-])(\d{1,2})(?::(\d\d))?$/.exec(offset.replaceAll(' ', ''))
  if (offset && !o) return undefined
  const iso = `${t[1]}T${t[2]}${t[3] ?? ':00'}${o ? `${o[1]}${o[2].padStart(2, '0')}:${o[3] ?? '00'}` : SERVER}`
  return Number.isNaN(Date.parse(iso)) ? undefined : iso
}

/** Anyone can edit the wiki, so only links to the game's own sites are kept. */
export function officialLink(...urls: string[]): string | undefined {
  return urls.find((u) => /^https:\/\/([\w-]+\.)*(hoyolab|hoyoverse|mihoyo)\.com\/[^\s"'<>]*$/.test(u))
}

/** On every story quest, so that "always ignore" and pins hold for the later ones too. */
export const STORY_SERIES = 'Main story'

/** `part`: a shorter event inside this one that belongs in another section. */
export type Sorted = { event: GameEvent; part?: GameEvent; unknownGroup?: string } | { hidden: string } | { problem: string }

/**
 * The first 10 days of Stygian Onslaught, when its bosses can be farmed for artifacts. Its dates are
 * only in the page's text; a new page can lack them for a while.
 */
function disturbanceOutbreak(text: string, stygian: GameEvent): GameEvent {
  const day = new Date(Date.parse(`${stygian.start.slice(0, 10)}T00:00:00Z`) + 10 * 24 * HOUR).toISOString().slice(0, 10)
  const event: GameEvent = { name: 'Disturbance Outbreak', section: 'resin', start: stygian.start, end: isoTime(`${day} 03:59:59`, ''), reward: 'Extra artifacts from Stygian Onslaught bosses (Hard and up)' }
  const time = '(\\d{4})/(\\d\\d)/(\\d\\d) (\\d\\d:\\d\\d)'
  const t = new RegExp(`Disturbance Outbreak: *${time} *[-~–] *${time}`).exec(text)
  const start = t && isoTime(`${t[1]}-${t[2]}-${t[3]} ${t[4]}`, '')
  const end = t && isoTime(`${t[5]}-${t[6]}-${t[7]} ${t[8]}${t[8].endsWith(':59') ? ':59' : ''}`, '')
  if (start && end && Date.parse(end) > Date.parse(start)) Object.assign(event, { start, end })
  if (stygian.link) event.link = stygian.link
  return event
}

export function sortEvent(page: WikiPage): Sorted {
  const text = page.text.replace(/<!--[\s\S]*?-->/g, '')
  if (!/\{\{Event\s*\n/.test(text)) return { problem: `${page.title}: no event box on its wiki page` }
  const name = (field(text, 'name') || page.title)
    .replaceAll(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/[ /]\d{4}-\d\d-\d\d$/, '')
    .replace(/ \(Event\)$/, '')
    .slice(0, 100)
  const type = field(text, 'type')
  const group = field(text, 'group')
  const groups = [group, field(text, 'group2')]
  const endField = field(text, 'time_end')

  if (HIDDEN.has(group)) return { hidden: group }
  if (groups.some((g) => g.startsWith('Miliastra')) || page.title.includes('Miliastra') || name.includes('Miliastra')) return { hidden: 'Miliastra' }
  if (endField === 'none') return { hidden: 'permanent' }

  let section: EventSection
  let lowPriority = false
  let extra = ''
  let unknownGroup: string | undefined
  if (type.startsWith('Web')) {
    if (group === 'Login') return { hidden: 'HoYoLAB check-in' }
    if (/social media|belugacpn\.jp/i.test(text)) return { hidden: 'social media' }
    section = 'web'
    lowPriority = /returning/i.test(text) && /\binvit/i.test(text) && /draw/i.test(text)
  } else if (group === 'Stygian Onslaught') section = 'endgame'
  // The quest is permanent, but these rewards for it aren't.
  else if (group === 'Archon Quest') section = 'story'
  else if (group === 'Exploration Mission') section = 'longterm'
  else if (group === PICK_5) {
    // The later reruns are only for accounts made after a certain patch.
    if (/completed registration|register after/i.test(/===?\s*Requirements\s*===?([\s\S]*?)(?:\n==|$)/.exec(text)?.[1] ?? '')) return { hidden: 'new accounts only' }
    section = 'longterm'
    extra = 'Free 5★ of your choice'
  } else {
    const resin = RESIN.find(([pattern]) => pattern.test(name))
    section = resin ? 'resin' : 'limited'
    extra = resin?.[1] ?? ''
    if (!resin && !LIMITED.has(group)) unknownGroup = group
  }

  // Resin bonuses start with the daily reset; the wiki's box sometimes says 10:00 like other events.
  const startField = field(text, 'time_start')
  const start = section === 'resin' ? isoTime(startField.replace(/ .*/, ' 04:00:00'), '') : isoTime(startField, field(text, 'time_start_offset'))
  if (!start) return { problem: `${page.title}: its start time couldn't be read` }
  const end = isoTime(endField, field(text, 'time_end_offset'))
  if (end && Date.parse(end) <= Date.parse(start)) return { problem: `${page.title}: it ends before it starts` }

  const primogems = Number(/^\s*\|\s*Primogem\s*=\s*([\d,]+)/m.exec(text)?.[1].replaceAll(',', '') ?? 0)
  const weapon = field(text, 'rewardType') === 'Weapon' ? field(text, 'reward') : ''
  const reward = [primogems ? `${primogems.toLocaleString('en-CA')} Primogems` : '', weapon, extra].filter(Boolean).join(', ')
  const link = section === 'web' ? officialLink(field(text, 'link2'), field(text, 'link')) : officialLink(field(text, 'link'))
  const event: GameEvent = { name, section, start }
  if (end) event.end = end
  if (reward) event.reward = reward
  if (lowPriority) event.lowPriority = true
  if (link) event.link = link
  // Its seasons have names of their own.
  if (section === 'endgame') event.series = group
  if (section === 'story') event.series = STORY_SERIES
  if (group === 'Stygian Onslaught') return { event, part: disturbanceOutbreak(text, event) }
  return { event, unknownGroup }
}

/** 05:59:59 is the patch's end in Asia, one minute to maintenance. Other times are on the server's clock. */
export const patchZone = (time: string) => (/ 05:59(:59)?$/.test(time) ? 'GMT+8' : '')

export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Corrects end dates with the official in-game notices. Most of their times are on the server's
 * clock, but moments that are the same worldwide (the patch's end) come in Asia's, Europe's or
 * America's time, at random from one request to the next. So a difference of up to 13 hours from
 * the wiki says nothing, and the patch's end is only used for its day.
 *
 * Stygian Onslaught always ends with the patch: at 03:59 on update day in America.
 */
export function applyNotices(events: GameEvent[], notices: Notice[]): { events: GameEvent[]; changes: string[] } {
  const patchEnd = notices.find((n) => /^Version .* Update Details$/.test(n.subtitle))?.end_time
  // Maintenance starts at 06:00 in Asia, which is still the day before in America (17:00).
  const patchDay = patchEnd && new Date(Date.parse(`${patchEnd.replace(' ', 'T')}Z`) - (Number(patchEnd.slice(11, 13)) < 12 ? 24 * HOUR : 0)).toISOString().slice(0, 10)
  const changes: string[] = []
  const fixed = events.map((e) => {
    // A web event's notice doesn't say which time zone it means.
    if (e.section === 'web') return e
    const notice = notices.find((n) => plain(n.subtitle) === plain(e.name))
    let end = notice && isoTime(notice.end_time, patchZone(notice.end_time))
    if (e.name.startsWith('Stygian Onslaught') && patchDay) end = isoTime(`${patchDay} 03:59:59`, '')
    // Before the start: a notice left over from an earlier run.
    if (!end || Date.parse(end) <= Date.parse(e.start)) return e
    if (e.end ? Math.abs(Date.parse(end) - Date.parse(e.end)) <= 13 * HOUR : !end.includes(':59')) return e
    changes.push(`${e.name}: ends ${end} (the wiki says ${e.end ?? 'nothing'})`)
    return { ...e, end }
  })
  return { events: fixed, changes }
}

/** Over for good: its shop has closed too. */
export const isOver = (e: GameEvent, now: number) => !!e.end && Date.parse(e.shop?.end ?? e.end) <= now

/**
 * The list to save. If all that happened is that finished events left the wiki's list, the old list
 * stays: the app already hides those, and saving would only redeploy the site for nothing.
 */
export function nextList(old: GameEvent[], found: GameEvent[], now: number): GameEvent[] {
  const key = (e: GameEvent) => JSON.stringify([e.name, e.section, e.start, e.end, e.stays, e.reward, e.tag, e.lowPriority, e.link, e.series, e.phases, e.shop, e.startUnknown, e.hiddenEarly])
  const before = new Set(old.map(key))
  const after = new Set(found.map(key))
  const gone = old.filter((e) => !after.has(key(e)))
  const same = found.every((e) => before.has(key(e))) && gone.every((e) => isOver(e, now))
  return same ? old : [...found].sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.name.localeCompare(b.name, 'en'))
}
