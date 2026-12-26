// Keeps the HI3 banner list and versions up to date. Run by .github/workflows/hi3-banners.yml every
// day, or by hand: `node scripts/hi3/update.ts`. Only the current patch and the next one change.
//
// - Which supplies run when: gamersfate.fr's article about the patch, out 3 to 4 weeks before it.
// - Its dates are checked against HoYo's Chinese posts on Miyoushe (four weeks ahead of us), kept in
//   china.json so each is opened only once. HoYo's win. Many reruns have their dates only in a picture.
// - HoYo's global posts on HoYoLAB win over both, for the end of a patch's new supplies.
// - Who a French or Chinese name is: names.json, which learns new ones from HoYo's own titles.
// - Which weapon and stigmata a battlesuit has: the HI3 wiki, or HoYo's post until the wiki has it.
//   Kept in gear.json.
// - A picture for every item that doesn't have one yet: HoYo's debut posts, or the wiki. Fetched by
//   scripts/art/banner-art.py (needs Python with Pillow).
//
// Anything it can't work out is left out and listed in tmp/hi3-problems.md. It never guesses.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import {
  CHINA_AHEAD,
  addDays,
  applyOfficial,
  applyOfficialEnds,
  artItems,
  artJob,
  debutPost,
  gearFromItems,
  gearFromPost,
  learnChinese,
  mergeGear,
  officialBanners,
  officialEnds,
  parseArticle,
  parseChinaPost,
  parseItem,
  plainText,
  replacePatch,
  toBanners,
  type Banner,
  type ChinaPost,
  type Gear,
  type Names,
  type Post,
  type Title,
} from './parse.ts'

const DATA = 'src/games/pulldata/hi3.json'
const GEAR = 'scripts/hi3/gear.json'
const NAMES = 'scripts/hi3/names.json'
const CHINA = 'scripts/hi3/china.json'
const VERSIONS = 'src/games/versions.ts'
const PROBLEMS = 'tmp/hi3-problems.md'
const WIKI = 'https://honkaiimpact3.fandom.com/api.php?format=json&'
const ARTICLES = 'https://gamersfate.fr/wp-json/wp/v2/posts?_fields=slug,content&slug='
const ARTICLE = 'honkai-impact-3rd-event-version-'
const MIYOUSHE = 'https://bbs-api.miyoushe.com/post/wapi/'
const HOYOLAB = 'https://bbs-api-os.hoyolab.com/community/post/wapi/'
const SEARCH = 'https://bbs-api-os.hoyolab.com/community/search/wapi/search/post?game_id=1&page_size=20&keyword='
const ART = 'src/assets/banners/hi3'
const ART_JOBS = 'tmp/hi3-art-jobs.json'
const OFFICIAL_ACCOUNT = '147839994'
const CHINA_ACCOUNT = '73565430'

/** By post id. A post without supplies in it is kept too, so it isn't opened again. */
type ChinaPosts = Record<string, { posted: string; supplies: ChinaPost[] }>

interface Data {
  banners: Banner[]
  items: { character: Record<string, string[]>; weapon: Record<string, string[]>; astralop: Record<string, string[]> }
  standard: Record<string, string[]>
  filler: Record<string, string[]>
  owners: Record<string, string>
}

const today = new Date().toISOString().slice(0, 10)
const problems: string[] = []

async function get(url: string, headers: Record<string, string> = {}): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'gacha-tracker-import/1.0', ...headers }, signal: AbortSignal.timeout(30_000) })
      if (!r.ok) throw new Error(`${r.status} from ${url}`)
      return await r.text()
    } catch (e) {
      if (attempt === 3) throw e
      await new Promise((done) => setTimeout(done, 2000 * attempt))
    }
  }
}
const json = async <T>(url: string, headers?: Record<string, string>) => JSON.parse(await get(url, headers)) as T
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

/** HoYo's recent posts about new supplies, as text, and the titles of all recent posts. */
async function hoyoPosts(): Promise<{ texts: string[]; titles: Title[] }> {
  type Item = { post: { post_id: string; subject: string; multi_language_info?: { lang_subject?: Record<string, string> } } }
  type List = { data: { list: Item[]; next_offset?: string } }
  const posts: Item['post'][] = []
  let offset = ''
  for (let page = 0; page < 3; page++) {
    const r = await json<List>(`${HOYOLAB}userPost?uid=${OFFICIAL_ACCOUNT}&size=50&offset=${offset}`)
    posts.push(...r.data.list.map((x) => x.post))
    offset = r.data.next_offset ?? ''
    if (!offset) break
  }
  const about = posts.filter((p) => /debut|coming soon/i.test(p.subject) && !/outfit|trailer|event/i.test(p.subject))
  const texts = await Promise.all(
    about.map(async (p) => {
      const r = await json<{ data: { post: { post: { content: string } } } }>(`${HOYOLAB}getPostFull?post_id=${p.post_id}`)
      return plainText(r.data.post.post.content)
    }),
  )
  const titles = posts.map((p) => {
    const l = p.multi_language_info?.lang_subject ?? {}
    return { en: l['en-us'] ?? p.subject, fr: l['fr-fr'] ?? '', zh: l['zh-cn'] ?? '' }
  })
  return { texts, titles }
}

const pause = () => new Promise((done) => setTimeout(done, 2500))

/**
 * HoYo's Chinese posts about supplies since a day: the ones already read, and new ones. Few and slow
 * on purpose: opening many quickly sets off the site's traffic check. What's left waits for the next run.
 */
async function chinaPosts(known: ChinaPosts, since: string): Promise<ChinaPosts> {
  type Found = { retcode: number; data?: { posts?: Listed[]; list?: Listed[] } }
  type Listed = { post: { uid: string | number; post_id: string; subject: string; created_at: number } }
  type Full = { retcode: number; data?: { post: { post: { content: string; structured_content?: string } } } }
  const headers = { Referer: 'https://www.miyoushe.com/' }
  const out: ChinaPosts = Object.fromEntries(Object.entries(known).filter(([, p]) => p.posted >= since))
  const found = new Map<string, { subject: string; posted: string }>()
  for (const word of ['角色补给', '装备补给', '协同补给', '主题补给', '跃升补给', '跃升武装']) {
    const r = await json<Found>(`${MIYOUSHE}searchPosts?gids=1&size=50&keyword=${encodeURIComponent(word)}`, headers)
    if (r.retcode) throw new Error(`Miyoushe answered ${r.retcode}`)
    for (const { post: p } of r.data?.posts ?? r.data?.list ?? []) {
      // The day it was in China.
      const posted = new Date(p.created_at * 1000 + 8 * 3_600_000).toISOString().slice(0, 10)
      const subject = plainText(p.subject)
      if (String(p.uid) === CHINA_ACCOUNT && /补给】/.test(subject) && !/服装/.test(subject) && posted >= since) found.set(p.post_id, { subject, posted })
    }
    await pause()
  }
  const fresh = [...found].filter(([id]) => !out[id]).sort((a, b) => b[1].posted.localeCompare(a[1].posted))
  for (const [id, { subject, posted }] of fresh.slice(0, 12)) {
    const r = await json<Full>(`${MIYOUSHE}getPostFull?gids=1&post_id=${id}`, headers)
    const post = r.data?.post.post
    if (r.retcode || !post) {
      console.warn(`Miyoushe answered ${r.retcode}, so its newest posts wait for the next run.`)
      break
    }
    let text = plainText(post.content)
    if (post.structured_content) {
      text = (JSON.parse(post.structured_content) as { insert: unknown }[]).map((o) => (typeof o.insert === 'string' ? o.insert : '\n')).join('')
    }
    out[id] = { posted, supplies: parseChinaPost(subject, text, posted) }
    await pause()
  }
  return out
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

// The current patch and the one after it, whichever number that gets.
const running = [...versionStarts].filter(([, start]) => start <= today).at(-1)![0]
const [major, minor] = running.split('.').map(Number)
const slugs = [running, `${major}.${minor + 1}`, `${major + 1}.0`]
const answer = await json<{ slug: string; content: { rendered: string } }[]>(ARTICLES + slugs.map((v) => ARTICLE + v.replace('.', '-')).join(','))
const articles = slugs.flatMap((v) => {
  const a = answer.find((x) => x.slug === ARTICLE + v.replace('.', '-'))
  return a ? [{ version: v, html: a.content.rendered }] : []
})
if (articles[0]?.version !== running) problems.push(`${running}: gamersfate.fr has no article for it. Its banners were left as they were.`)

let posts: string[] = []
let titles: Title[] = []
try {
  const hoyo = await hoyoPosts()
  posts = hoyo.texts
  titles = hoyo.titles
} catch (e) {
  // The article's dates still stand; the next run checks them.
  console.warn(`HoYoLAB couldn't be read, so its end dates weren't checked: ${String(e)}`)
}
let china = read<ChinaPosts>(CHINA)
try {
  // China's posts for a patch come up to a few days before it starts there.
  china = await chinaPosts(china, addDays(versionStarts.get(running)!, -CHINA_AHEAD - 7))
} catch (e) {
  console.warn(`Miyoushe couldn't be read, so only the posts already known were used: ${String(e)}`)
}
const names = read<Names>(NAMES)

const wikiNames = await wikiPages(['Module:Battlesuit/data', 'Module:AstralOp/data'])
const keys = (text: string) => [...text.matchAll(/^\t?\["([^"]+)"\]\s*=\s*\{/gm)].map((m) => m[1]).filter((n) => n !== 'Name')
const battlesuits = [...new Set([...keys(wikiNames.find((p) => p.title === 'Module:Battlesuit/data')?.text ?? ''), ...old.items.character['5']])]
if (battlesuits.length < 50) throw new Error("The wiki's battlesuit list couldn't be read")
const astralPages = await json<{ query: { categorymembers: { title: string }[] } }>(`${WIKI}action=query&list=categorymembers&cmtitle=Category:AstralOps&cmlimit=200&cmnamespace=0`)
const postAstralops = posts.flatMap((t) => [...t.matchAll(/S-rank AstralOp ([A-Z][\w' ]*?) (?:within|in) \d+/g)].map((m) => m[1]))
const astralops = [...new Set([...astralPages.query.categorymembers.map((c) => c.title.replace(/ \(AstralOp\)$/, '')), ...postAstralops, ...old.items.astralop['5']])]

learnChinese(titles, names, battlesuits, astralops)

gear = mergeGear(gear, (await Promise.all(articles.map((a) => wikiGear(a.version)))).flat())
gear = mergeGear(gear, posts.flatMap((t) => gearFromPost(t, battlesuits) ?? []))

let banners = old.banners
for (const { version: v, html } of articles) {
  try {
    const known = versionStarts.get(v)
    // Patches run 7 to 10 weeks.
    const since = versionStarts.get(running)!
    const article = parseArticle(html, known ?? { after: addDays(since, 40), before: addDays(since, 90) })
    const { start, end, supplies } = article
    const inPatch = (b: Banner) => b[1] >= start && b[1] <= end
    const sources = { names, titles, battlesuits, astralops, gear }
    const { banners: found, skipped } = toBanners(supplies, v, sources)
    const official = officialBanners(Object.values(china).flatMap((p) => p.supplies), v, { start, end }, sources)
    const checked = applyOfficial(found, official.banners)
    const doubts = supplies.filter((s) => s.doubt && !checked.confirmed.some((b) => b[1] === s.start && b[2] === s.end))
    const { banners: dated, changed } = applyOfficialEnds(checked.banners, posts.flatMap((t) => officialEnds(t, v, start)), start)
    const { banners: kept, notes } = replacePatch(banners.filter(inPatch), dated, today)
    problems.push(
      ...article.skipped.map((s) => `${v}: ${s}`),
      ...skipped,
      ...doubts.map((s) => `${v} "${s.title}" (${s.doubt}): the weekday doesn't fit the date, so one of them is wrong. Used the date.`),
      ...official.unknown.map((n) => `${v}: a Chinese post is about 「${n}」, which isn't in scripts/hi3/names.json, so its dates weren't checked.`),
      ...[...checked.changed, ...changed, ...notes].map((c) => `${v} ${c}`),
    )
    banners = [...banners.filter((b) => !inPatch(b)), ...kept]
    if (v === running && articles.length === 1 && end < addDays(today, 10)) problems.push(`${v} ends on ${end}, and gamersfate.fr has no article for the next patch yet.`)
    // The Patch field shouldn't offer a version before it's out.
    if (!known && start <= today) {
      versionStarts.set(v, start)
      const eol = versionsFile.includes('\r\n') ? '\r\n' : '\n'
      versionsFile = versionsFile.replace(/(\n {2}hi3: \[\r?\n[\s\S]*?)(\r?\n {2}\],)/, (_, list: string, close: string) => `${list}${eol}    ['${v}', '${start}'],${close}`)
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
const perLine = (o: object) => `{\n${Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`
writeFileSync(NAMES, perLine(names))
writeFileSync(CHINA, perLine(china))
writeFileSync(VERSIONS, versionsFile)
mkdirSync('tmp', { recursive: true })
await updateArt()
writeFileSync(PROBLEMS, problems.map((p) => `- ${p}\n`).join(''))
console.log(`${data.banners.length} banners, versions ${articles.map((a) => a.version).join(', ')} checked.`)
if (problems.length) console.log(`Needs a look:\n${problems.join('\n')}`)
