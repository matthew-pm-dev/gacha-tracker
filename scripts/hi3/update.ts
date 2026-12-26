// Keeps the HI3 banner list and versions up to date. Run by .github/workflows/hi3-banners.yml every
// day, or by hand: `node scripts/hi3/update.ts` (add `--all` to redo every version the calendar has).
//
// - Which supplies run when: Marisa's calendar (marisaimpact.com/calendar92), posted about a month
//   early from the CN server with estimated global dates.
// - End dates of a patch's new supplies: HoYo's posts on HoYoLAB, which win over the calendar.
// - Which weapon and stigmata "X Equipment" or "X DLC" (a new Divine Key) means: the HI3 wiki, or
//   HoYo's post until the wiki has it. Kept in gear.json.
//
// - A picture for every item that doesn't have one yet: HoYo's debut posts, or the wiki. Fetched by
//   scripts/art/banner-art.py (needs Python with Pillow).
//
// Anything it can't work out is left out and listed in tmp/hi3-problems.md. It never guesses.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import {
  addDays,
  applyOfficialEnds,
  artItems,
  artJob,
  calendarVersions,
  debutPost,
  gearFromItems,
  gearFromPost,
  mergeGear,
  officialEnds,
  parseCalendar,
  parseItem,
  plainText,
  toBanners,
  type Banner,
  type Gear,
  type Post,
} from './parse.ts'

const DATA = 'src/games/pulldata/hi3.json'
const GEAR = 'scripts/hi3/gear.json'
const VERSIONS = 'src/games/versions.ts'
const PROBLEMS = 'tmp/hi3-problems.md'
const WIKI = 'https://honkaiimpact3.fandom.com/api.php?format=json&'
const HOYOLAB = 'https://bbs-api-os.hoyolab.com/community/post/wapi/'
const SEARCH = 'https://bbs-api-os.hoyolab.com/community/search/wapi/search/post?game_id=1&page_size=20&keyword='
const ART = 'src/assets/banners/hi3'
const ART_JOBS = 'tmp/hi3-art-jobs.json'
const OFFICIAL_ACCOUNT = '147839994'

interface Data {
  banners: Banner[]
  items: { character: Record<string, string[]>; weapon: Record<string, string[]>; astralop: Record<string, string[]> }
  standard: Record<string, string[]>
  filler: Record<string, string[]>
  owners: Record<string, string>
}

const all = process.argv.includes('--all')
const today = new Date().toISOString().slice(0, 10)
const problems: string[] = []

async function get(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'gacha-tracker-import/1.0' }, signal: AbortSignal.timeout(30_000) })
      if (!r.ok) throw new Error(`${r.status} from ${url}`)
      return await r.text()
    } catch (e) {
      if (attempt === 3) throw e
      await new Promise((done) => setTimeout(done, 2000 * attempt))
    }
  }
}
const json = async <T>(url: string) => JSON.parse(await get(url)) as T
const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T

type WikiPages = { query: { pages: Record<string, { title: string; revisions?: { slots: { main: { '*': string } } }[] }> } }
async function wikiPages(titles: string[]): Promise<{ title: string; text: string }[]> {
  const batches = Array.from({ length: Math.ceil(titles.length / 40) }, (_, i) => titles.slice(i * 40, i * 40 + 40))
  const answers = await Promise.all(
    batches.map((b) => json<WikiPages>(`${WIKI}action=query&prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent(b.join('|'))}`)),
  )
  return answers.flatMap((r) => Object.values(r.query.pages).map((p) => ({ title: p.title, text: p.revisions?.[0]?.slots.main['*'] ?? '' })))
}

/** Weapon and stigmata sets that came out in a version (its wiki page links to them). */
async function wikiGear(version: string): Promise<Gear[]> {
  const r = await json<{ parse?: { links: { ns: number; exists?: string; '*': string }[] } }>(`${WIKI}action=parse&prop=links&page=Version_${version}`)
  const titles = (r.parse?.links ?? []).filter((l) => l.ns === 0 && l.exists !== undefined).map((l) => l['*'])
  const items = (await wikiPages(titles)).flatMap((p) => parseItem(p.title, p.text) ?? [])
  return gearFromItems(items.filter((i) => i.version === version))
}

/** HoYo's recent posts about new supplies, as text. */
async function hoyoPosts(): Promise<string[]> {
  type List = { data: { list: { post: { post_id: string; subject: string } }[]; next_offset?: string } }
  const posts: { post_id: string; subject: string }[] = []
  let offset = ''
  for (let page = 0; page < 3; page++) {
    const r = await json<List>(`${HOYOLAB}userPost?uid=${OFFICIAL_ACCOUNT}&size=50&offset=${offset}`)
    posts.push(...r.data.list.map((x) => x.post))
    offset = r.data.next_offset ?? ''
    if (!offset) break
  }
  const about = posts.filter((p) => /debut|coming soon/i.test(p.subject) && !/outfit|trailer|event/i.test(p.subject))
  return Promise.all(
    about.map(async (p) => {
      const r = await json<{ data: { post: { post: { content: string } } } }>(`${HOYOLAB}getPostFull?post_id=${p.post_id}`)
      return plainText(r.data.post.post.content)
    }),
  )
}

/** HoYo's posts that mention a name. */
async function searchPosts(name: string): Promise<Post[]> {
  type Found = { data: { list: { post: { uid: string; subject: string; created_at: number }; image_list?: Post['images'] }[] } }
  const r = await json<Found>(SEARCH + encodeURIComponent(name))
  return r.data.list
    .filter((x) => String(x.post.uid) === OFFICIAL_ACCOUNT)
    .map((x) => ({ subject: plainText(x.post.subject), date: new Date(x.post.created_at * 1000).toISOString(), images: x.image_list ?? [] }))
}

/** Fetches the pictures that are missing. Problems here never stop the banner update. */
async function updateArt() {
  const missing = () => artItems(data.banners).filter((i) => !existsSync(`${ART}/${artJob(i).file}.webp`))
  const items = missing()
  if (!items.length) return
  const jobs = []
  for (const item of items) {
    const name = item.kind === 'weapon' ? data.owners[item.name] : item.name
    const kind = item.kind === 'weapon' ? 'battlesuit' : item.kind
    const set = gear.find((g) => g.weapon === item.name)
    let post: Post | undefined
    try {
      if (name) post = debutPost(name, kind, await searchPosts(name))
      // A later weapon (a Divine Key) isn't in its battlesuit's post.
      const out = versionStarts.get(set?.version ?? '') ?? data.banners.find((b) => b[3][0] === item.name)![1]
      if (item.kind === 'weapon' && post && post.date < addDays(out, -45)) post = undefined
    } catch (e) {
      console.warn(`HoYoLAB couldn't be searched for ${name}: ${String(e)}`)
    }
    jobs.push(artJob(item, post, set?.stigmata))
  }
  writeFileSync(ART_JOBS, JSON.stringify(jobs, null, 2))
  const run = spawnSync('python', ['scripts/art/banner-art.py', '--jobs', ART_JOBS], { stdio: 'inherit' })
  if (run.error) problems.push(`The pictures couldn't be fetched: ${run.error.message}`)
  problems.push(...missing().map((i) => `${i.name}: no picture found. Add one to scripts/art/banner-art.json as ${artJob(i).file}.`))
}

const old = read<Data>(DATA)
let gear = read<Gear[]>(GEAR)
let versionsFile = readFileSync(VERSIONS, 'utf8')
const hi3Block = /\n {2}hi3: \[\r?\n([\s\S]*?)\r?\n {2}\],/.exec(versionsFile)?.[1]
if (!hi3Block) throw new Error(`No hi3 list in ${VERSIONS}`)
const versionStarts = new Map([...hi3Block.matchAll(/\['([\d.]+)', '([\d-]+)'\]/g)].map((m) => [m[1], m[2]]))
const page = (v: string) => get(`https://marisaimpact.com/calendar${v.replace('.', '')}`)

const newestKnown = [...versionStarts.keys()].at(-1)!
const listed = calendarVersions(await page(newestKnown))
if (!listed.length) throw new Error("The calendar's version menu is missing: has the page changed?")
const current = [...versionStarts].filter(([, start]) => start <= today).at(-1)![0]
const wanted = listed.filter((v) => all || Number(v) >= Number(current)).sort((a, b) => Number(a) - Number(b))

let posts: string[] = []
try {
  posts = await hoyoPosts()
} catch (e) {
  // The calendar's dates still stand; the next run checks them.
  console.warn(`HoYoLAB couldn't be read, so end dates weren't checked: ${String(e)}`)
}

const names = await wikiPages(['Module:Battlesuit/data', 'Module:AstralOp/data'])
const keys = (text: string) => [...text.matchAll(/^\t?\["([^"]+)"\]\s*=\s*\{/gm)].map((m) => m[1]).filter((n) => n !== 'Name')
const battlesuits = [...new Set([...keys(names.find((p) => p.title === 'Module:Battlesuit/data')?.text ?? ''), ...old.items.character['5']])]
if (battlesuits.length < 50) throw new Error("The wiki's battlesuit list couldn't be read")
const astralPages = await json<{ query: { categorymembers: { title: string }[] } }>(`${WIKI}action=query&list=categorymembers&cmtitle=Category:AstralOps&cmlimit=200&cmnamespace=0`)
const postAstralops = posts.flatMap((t) => [...t.matchAll(/S-rank AstralOp ([A-Z][\w' ]*?) (?:within|in) \d+/g)].map((m) => m[1]))
const astralops = [...new Set([...astralPages.query.categorymembers.map((c) => c.title.replace(/ \(AstralOp\)$/, '')), ...postAstralops, ...old.items.astralop['5']])]

// A few versions at a time, to go easy on the wiki.
const gearVersions = [...new Set(all ? [...versionStarts.keys()].filter((x) => Number(x) >= 7.3).concat(wanted) : wanted)]
for (let i = 0; i < gearVersions.length; i += 4) {
  gear = mergeGear(gear, (await Promise.all(gearVersions.slice(i, i + 4).map(wikiGear))).flat())
}
gear = mergeGear(gear, posts.flatMap((t) => gearFromPost(t, battlesuits) ?? []))

let banners = old.banners
for (const v of wanted) {
  try {
    // A new patch starts within a few months of the newest known one.
    const near = versionStarts.get(v) ?? addDays([...versionStarts.values()].at(-1)!, 60)
    const cal = parseCalendar(await page(v), near)
    const known = versionStarts.get(v)
    if (known && known !== cal.start) problems.push(`${v}: the calendar starts it on ${cal.start}, the app on ${known}.`)
    const { banners: found, skipped } = toBanners(cal.entries, v, { battlesuits, astralops, gear })
    const { banners: checked, changed } = applyOfficialEnds(found, posts.flatMap((t) => officialEnds(t, v, cal.start)), cal.start)
    problems.push(...skipped, ...changed.map((c) => `${v} ${c}`))
    banners = [...banners.filter((b) => b[1] < cal.start || b[1] > cal.end), ...checked]
    // The Patch field shouldn't offer a version before it's out.
    if (!known && cal.start <= today) {
      versionStarts.set(v, cal.start)
      const eol = versionsFile.includes('\r\n') ? '\r\n' : '\n'
      versionsFile = versionsFile.replace(/(\n {2}hi3: \[\r?\n[\s\S]*?)(\r?\n {2}\],)/, (_, list: string, close: string) => `${list}${eol}    ['${v}', '${cal.start}'],${close}`)
    }
  } catch (e) {
    problems.push(`${v}: ${e instanceof Error ? e.message : String(e)}. Its banners were left as they were.`)
  }
}
const order = ['battlesuit', 'equipment', 'astralop', 'ascension', 'armament']
banners.sort((a, b) => a[1].localeCompare(b[1]) || order.indexOf(a[0]) - order.indexOf(b[0]) || a[3][0].localeCompare(b[3][0]))

const sorted = (list: string[]) => [...new Set(list)].sort((a, b) => a.localeCompare(b, 'en'))
const data: Data = {
  banners,
  items: {
    character: { 5: sorted([...old.items.character['5'], ...gear.map((g) => g.suit), ...banners.filter((b) => ['battlesuit', 'ascension'].includes(b[0])).flatMap((b) => b[3])]) },
    // The app keeps weapons and stigmata together as Equipment.
    weapon: { 5: sorted(gear.flatMap((g) => [g.weapon, ...g.stigmata])) },
    astralop: { 5: sorted([...old.items.astralop['5'], ...banners.filter((b) => b[0] === 'astralop').flatMap((b) => b[3])]) },
  },
  standard: {},
  filler: {},
  owners: Object.fromEntries(gear.map((g) => [g.weapon, g.suit])),
}

/** One banner or list per line, so changes are easy to read. */
function format(d: Data): string {
  const list = (o: Record<string, string[]>) => JSON.stringify(o)
  return `{
  "banners": [
${d.banners.map((b) => `    ${JSON.stringify(b)}`).join(',\n')}
  ],
  "items": {
    "character": ${list(d.items.character)},
    "weapon": ${list(d.items.weapon)},
    "astralop": ${list(d.items.astralop)}
  },
  "standard": {},
  "filler": {},
  "owners": ${JSON.stringify(d.owners)}
}
`
}
writeFileSync(DATA, format(data))
writeFileSync(GEAR, `[\n${gear.map((g) => `  ${JSON.stringify(g)}`).join(',\n')}\n]\n`)
writeFileSync(VERSIONS, versionsFile)
mkdirSync('tmp', { recursive: true })
await updateArt()
writeFileSync(PROBLEMS, problems.map((p) => `- ${p}\n`).join(''))
console.log(`${data.banners.length} banners, versions ${wanted.join(', ')} checked.`)
if (problems.length) console.log(`Needs a look:\n${problems.join('\n')}`)
