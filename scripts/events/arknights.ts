// Sorts Arknights' events: the game's own data first (exact times and shops, but mostly only from
// launch day), then what only the wiki has (upcoming, birthday and web events). The rules are
// explained in docs/EVENTS.md. No fetching here, so everything can be tested.
import type { EventSection, GameEvent } from '../../src/games/events/types.ts'
import { plain } from './parse.ts'

const DAY = 86_400_000
const SERVER_HOURS = -7
const SERVER = '-07:00' // Global's clock, all year

/** Seconds since 1970, as the game has them, on the server's clock. */
export const gameTime = (seconds: number) => `${new Date((seconds + SERVER_HOURS * 3600) * 1000).toISOString().slice(0, 19)}${SERVER}`

/** One entry of `basicInfo` in activity_table.json. */
export interface Activity {
  type: string
  displayType: string
  name: string
  startTime: number
  endTime: number
  /** When its shop closes, or its rewards can't be claimed any more. */
  rewardEndTime: number
  templateShopId: string | null
  isReplicate: boolean
}
interface Period {
  startTs: number
  endTs: number
}
/** The parts used of the game's data files. */
export interface GameData {
  activities: Record<string, Activity>
  contracts: Record<string, Period & { name: string }>
  /** When all supply stages are open. */
  supplies: Record<string, { startTime: number; endTime: number }>
  stages: Record<string, { name: string }>
  annihilation: (Period & { stageId: string })[]
  strategies: Record<string, { name: string; startTime: number; updates: { topicUpdateTime: number; topicEndTime: number }[] }>
  banners: { gachaPoolId: string; gachaPoolName: string }[]
  freePulls: { poolId: string; openTime: number; endTime: number; freeCount: number }[]
}

const LOGIN = /^(CHECKIN_(ONLY|VS|VIDEO|ALL_PLAYER)|LOGIN_ONLY|PRAY_ONLY|BLESS_ONLY|SWITCH_ONLY|UNIQUE_ONLY|FLIP_ONLY|FLOAT_PARADE|GRID_GACHA(_V\d+)?|RECRUIT_ONLY)$/
const STORY = /^TYPE_(ACT9D0|ACT\d+SIDE|MAINSS)$/
const MODE = /^(BOSS_RUSH|ENEMY_DUEL|(AUTOCHESS|HALFIDLE)_\w+|VEC_BREAK(_V\d+)?|MULTIPLAY(_\w+)?|TEAM_QUEST|ACT_FOOTBALL|ARCADE|INTERLOCK|MAIN_BUFF|APRIL_FOOL|COLLECTION|MISSION_ONLY)$/

/** Modes that come back under other names, so "always ignore" covers all of their seasons. */
const SERIES = ['Contingency Contract', 'Trials for Navigator', 'Vector Breakthrough', 'Stronghold Protocol', 'Duel Channel', 'Icebreaker', 'Poly Vision Museum', 'Interactive Exhibition']
const seriesOf = (name: string) => SERIES.find((s) => name.startsWith(s))

const RERUN = / ?(?:- |\/)?(?:Rerun|Retrospection)$/
const tidy = (name: string) => name.replace(/\s+/g, ' ').trim()

export type Kind = { section: EventSection; tag?: string; unknown?: string } | { hidden: string }

export function activityKind(a: Pick<Activity, 'type' | 'displayType' | 'isReplicate'>): Kind {
  if (a.type === 'CHECKIN_ACCESS') return { hidden: 'monthly card promotion' }
  if (LOGIN.test(a.type)) return { section: 'login' }
  if (a.type === 'MINISTORY' || a.displayType === 'MINISTORY') return { section: 'limited', tag: 'Mini story' }
  if (a.type === 'TYPE_MAINSS') return { section: 'limited', tag: 'Main story' }
  if (STORY.test(a.type) || a.displayType === 'SIDESTORY') return { section: 'limited', tag: a.isReplicate ? 'Rerun' : 'Side story' }
  if (MODE.test(a.type)) return { section: 'modes' }
  return { section: 'modes', unknown: a.type }
}

const event = (name: string, section: EventSection, start: number, end: number, more: Partial<GameEvent> = {}): GameEvent => ({ name, section, start: gameTime(start), end: gameTime(end), ...more })

export interface Read {
  events: GameEvent[]
  log: string[]
  problems: string[]
}

/** Everything in the game's data that isn't over yet. */
export function gameEvents(data: GameData, now: number): Read {
  const result: Read = { events: [], log: [], problems: [] }
  const open = (end: number) => end * 1000 > now

  for (const a of Object.values(data.activities)) {
    if (!open(Math.max(a.endTime, a.rewardEndTime))) continue
    const kind = activityKind(a)
    const name = tidy(a.name)
    if ('hidden' in kind) {
      result.log.push(`Hidden: ${name} (${kind.hidden})`)
      continue
    }
    if (kind.unknown) result.problems.push(`${name}: new kind of event, "${kind.unknown}". Shown under challenge and special modes until it has a rule.`)
    const e = event(kind.section === 'limited' ? name.replace(RERUN, '') : name, kind.section, a.startTime, a.endTime)
    if (kind.tag) e.tag = kind.tag
    const series = kind.section === 'modes' && seriesOf(name)
    if (series) e.series = series
    if (a.rewardEndTime > a.endTime) e.shop = { name: a.templateShopId || kind.section === 'limited' ? 'Event shop' : 'Rewards', end: gameTime(a.rewardEndTime) }
    result.events.push(e)
  }

  for (const c of Object.values(data.contracts))
    if (open(c.endTs)) result.events.push(event(`Contingency Contract: ${c.name}`, 'modes', c.startTs, c.endTs, { series: 'Contingency Contract' }))

  for (const s of Object.values(data.supplies))
    if (open(s.endTime)) result.events.push(event('All supply stages open', 'resin', s.startTime, s.endTime, { reward: 'Every supply and chip stage, every day' }))

  for (const f of data.freePulls) {
    if (!open(f.endTime)) continue
    const banner = data.banners.find((b) => b.gachaPoolId === f.poolId)?.gachaPoolName ?? 'limited banner'
    result.events.push(event(`Free daily pull: ${banner}`, 'login', f.openTime, f.endTime, { reward: `${f.freeCount} free ${f.freeCount === 1 ? 'pull' : 'pulls'} a day, lost if not used`, series: 'Free daily pull' }))
  }

  // Only the newest theme gets monthly content.
  const theme = Object.values(data.strategies).sort((a, b) => b.startTime - a.startTime)[0]
  const month = theme?.updates.find((u) => open(u.topicEndTime))
  // The first month has a placeholder start, long before the theme's.
  if (month) result.events.push(event('Integrated Strategies', 'seasonal', Math.max(month.topicUpdateTime, theme.startTime), month.topicEndTime, { reward: `Monthly squad and contracts: ${theme.name}` }))

  for (const r of data.annihilation) {
    if (!open(r.endTs)) continue
    const map = data.stages[r.stageId]?.name
    result.events.push(event('Annihilation: rotating map', 'seasonal', r.startTs, r.endTs, map ? { reward: map } : {}))
  }
  return result
}

/** An event in the wiki's "Ongoing/upcoming" table. */
export interface WikiRow {
  name: string
  type: string
  start: string
  end?: string
}

/** "2027/01/11 08:00:00" on the server's clock; the hour can be missing. */
function wikiTime(value: string, usual: string): string | undefined {
  const m = /^(\d{4})\/(\d\d?)\/(\d\d?)(?: (\d\d:\d\d:\d\d))?$/.exec(value)
  if (!m) return undefined
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4] ?? usual}${SERVER}`
  return Number.isNaN(Date.parse(iso)) ? undefined : iso
}

/** The table on the wiki's Event page. Events without a global date are left out. */
export function wikiRows(text: string): WikiRow[] {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('{{Onup events cell')
    .slice(1)
    .flatMap((cell) => {
      const get = (key: string) => (new RegExp(`^\\|\\s*${key}\\s*=\\s*(.*?)(?:\\}\\})?\\s*$`, 'm').exec(cell)?.[1] ?? '').trim()
      const start = wikiTime(get('globalstart'), '08:00:00')
      const end = wikiTime(get('globalend'), '03:59:59')
      if (!get('name') || !start || (end && Date.parse(end) <= Date.parse(start))) return []
      return [{ name: (get('title') || get('name')).slice(0, 100), type: get('type').toLowerCase(), start, ...(end && { end }) }]
    })
}

const COMMON = new Set(['event', 'events', 'limited', 'time', 'login', 'sign', 'rerun', 'mission', 'missions', 'collaboration', 'celebration', 'with', 'from', 'that', 'this', 'into'])
const words = (name: string) => plain(name).split(' ').filter((w) => w.length > 3 && !COMMON.has(w))

/** The same event under the wiki's name: around the same days, with a word in common. */
export function sameEvent(row: Pick<WikiRow, 'name' | 'start' | 'end'>, e: GameEvent): boolean {
  const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= DAY
  if (!near(row.start, e.start)) return false
  const [a, b] = [plain(row.name.replace(RERUN, '')), plain(e.name)]
  if (a === b) return true
  return words(row.name).some((w) => words(e.name).includes(w))
}

/** Where a wiki event goes; `page` is its own page's text, for those without a kind. */
export function wikiKind(row: WikiRow, page: string): Kind {
  const { type, name } = row
  if (/rerun/.test(type) || RERUN.test(name)) return { section: 'limited', tag: 'Rerun' }
  if (/side ?story|intermezz/.test(type)) return { section: 'limited', tag: 'Side story' }
  if (/story collection|storycol/.test(type)) return { section: 'limited', tag: 'Mini story' }
  if (/episode|main/.test(type)) return { section: 'limited', tag: 'Main story' }
  if (/limited ?mode/.test(type) || seriesOf(name)) return { section: 'modes' }
  if (/web(page)? event/i.test(page)) return { section: 'web' }
  if (/^=+\s*(Login|Sign-in) event/im.test(page)) return { section: 'login' }
  // Collabs without stages of their own come with a sign-in.
  if (/crossover/.test(type)) return { section: 'login' }
  return { section: 'modes', unknown: type || 'no kind on the wiki' }
}

/** What only the wiki has. */
export function wikiOnly(rows: WikiRow[], known: GameEvent[], pages: Record<string, string>, now: number): Read {
  const result: Read = { events: [], log: [], problems: [] }
  for (const row of rows) {
    if (row.end && Date.parse(row.end) <= now) continue
    if (known.some((e) => sameEvent(row, e))) continue
    const kind = wikiKind(row, pages[row.name] ?? '')
    if ('hidden' in kind) continue
    if (kind.unknown) result.problems.push(`${row.name}: its kind isn't known (${kind.unknown}). Shown under challenge and special modes until it has a rule.`)
    const e: GameEvent = { name: kind.section === 'limited' ? row.name.replace(RERUN, '') : row.name, section: kind.section, start: row.start }
    if (row.end) e.end = row.end
    if (kind.tag) e.tag = kind.tag
    const series = kind.section === 'modes' && seriesOf(row.name)
    if (series) e.series = series
    result.events.push(e)
  }
  return result
}

/** Events only the wiki gave before, for a day when it can't be read. */
export const keepWikiEvents = (old: GameEvent[], found: GameEvent[], now: number) =>
  old.filter((o) => !!o.end && Date.parse(o.end) > now && !found.some((e) => sameEvent(o, e)))

/** The first "DURATION: December 23, 2026, 05:30 – January 2, 2027, 03:59 (UTC-7)" in an official notice. */
export function noticePeriod(html: string): { start: string; end: string } | undefined {
  const text = html.replace(/<[^>]+>/g, ' ').replaceAll('&nbsp;', ' ').replaceAll('&ndash;', '–').replace(/\s+/g, ' ')
  const time = '([A-Z][a-z]+ \\d{1,2}, \\d{4}), (\\d\\d:\\d\\d)'
  const m = new RegExp(`DURATION: ${time} [–-] ${time} \\(UTC-7\\)`).exec(text)
  if (!m) return undefined
  const iso = (day: string, clock: string, seconds: string) => {
    const date = new Date(`${day} 00:00:00 UTC`)
    return Number.isNaN(date.getTime()) ? undefined : `${date.toISOString().slice(0, 10)}T${clock}:${seconds}${SERVER}`
  }
  const start = iso(m[1], m[2], '00')
  const end = iso(m[3], m[4], m[4].endsWith('59') ? '59' : '00')
  return start && end && Date.parse(end) > Date.parse(start) ? { start, end } : undefined
}
