// Keeps Genshin's event list up to date. Run by .github/workflows/events.yml every day, or by hand:
// `node scripts/events/update.ts`. Three requests in all: the wiki's event list, those events' pages
// in one go, and the official in-game notices (for end dates). The rules are in docs/EVENTS.md.
//
// If the wiki can't be read it stops without changing anything. What needs a person goes in
// tmp/events-problems.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { GameEvent } from '../../src/games/events/types.ts'
import { applyNotices, listedEvents, nextList, sortEvent, type Notice } from './parse.ts'

const DATA = 'src/games/events/genshin.json'
const PROBLEMS = 'tmp/events-problems.md'
const WIKI = 'https://genshin-impact.fandom.com/api.php?format=json&'
const NOTICES =
  'https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/getAnnList?game=hk4e&game_biz=hk4e_global&bundle_id=hk4e_global&region=os_usa&lang=en&platform=pc&level=60&uid=100000000&channel_id=1'

async function json<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'gacha-tracker-import/1.0' }, signal: AbortSignal.timeout(20_000) })
      if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`)
      return (await r.json()) as T
    } catch (e) {
      if (attempt === 3) throw e
      await new Promise((done) => setTimeout(done, 3000 * attempt))
    }
  }
}

const listPage = await json<{ parse?: { text: { '*': string } } }>(`${WIKI}action=parse&prop=text&page=Event`)
const titles = listedEvents(listPage.parse?.text['*'] ?? '')
if (!titles.length) throw new Error("The wiki's event list is empty: has the page changed?")
// The wiki takes 50 pages per request.
if (titles.length > 50) throw new Error(`${titles.length} events listed, which can't be right: has the page changed?`)

type Pages = { query: { pages: Record<string, { title: string; revisions?: { slots: { main: { '*': string } } }[] }> } }
const pages = await json<Pages>(`${WIKI}action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&titles=${encodeURIComponent(titles.join('|'))}`)

const problems: string[] = []
const found: GameEvent[] = []
for (const p of Object.values(pages.query.pages)) {
  const sorted = sortEvent({ title: p.title, text: p.revisions?.[0]?.slots.main['*'] ?? '' })
  if ('event' in sorted) {
    found.push(sorted.event)
    if (sorted.unknownGroup) problems.push(`${p.title}: new kind of event, "${sorted.unknownGroup}". Shown under in-game limited until it has a rule.`)
  } else if ('problem' in sorted) problems.push(`${sorted.problem}. Left out.`)
  else console.log(`Hidden: ${p.title} (${sorted.hidden})`)
}

let notices: Notice[] = []
try {
  const r = await json<{ data: { list: { list: Notice[] }[] } }>(NOTICES)
  notices = r.data.list.flatMap((group) => group.list)
} catch (e) {
  // Keep end dates that an earlier run corrected; the next run checks them again.
  console.warn(`The in-game notices couldn't be read, so end dates weren't checked: ${String(e)}`)
}
const old = JSON.parse(readFileSync(DATA, 'utf8')) as GameEvent[]
const checked = applyNotices(found, notices)
if (!notices.length) checked.events = checked.events.map((e) => ({ ...e, end: old.find((o) => o.name === e.name && o.start === e.start)?.end ?? e.end }))
for (const c of checked.changes) console.log(`Corrected: ${c}`)

const list = nextList(old, checked.events, Date.now())
writeFileSync(DATA, list.length ? `[\n${list.map((e) => `  ${JSON.stringify(e)}`).join(',\n')}\n]\n` : '[]\n')
mkdirSync('tmp', { recursive: true })
writeFileSync(PROBLEMS, problems.map((p) => `- ${p}\n`).join(''))
console.log(`${titles.length} events on the wiki, ${checked.events.length} shown.`)
if (problems.length) console.log(`Needs a look:\n${problems.join('\n')}`)
