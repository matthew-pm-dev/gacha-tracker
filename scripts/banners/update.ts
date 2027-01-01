// Keeps the banner lists of Genshin, HSR, ZZZ, Endfield and Arknights up to date, and their versions (not Arknights'). Run by
// .github/workflows/banners.yml every 4 hours, or by hand: `node scripts/banners/update.ts` (add game
// ids to do only those). A few requests per game. The rules are in docs/BANNERS.md; HI3 has its own
// updater, scripts/hi3/.
//
// A game that can't be read keeps its list, and is named in tmp/banners-failed.txt. What needs a
// person goes in tmp/banners-problems.md. Pictures to fetch go in tmp/banner-art-jobs.json, for
// scripts/art/banner-art.py --jobs tmp/banner-art-jobs.json
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { PullData } from '../../src/games/pulldata/types.ts'
import { noticeText, patchNotes } from '../events/notes.ts'
import type { Notice, WikiPage } from '../events/parse.ts'
import { arknightsBanners, type Operator, type Pool } from './arknights.ts'
import { addVersion, artJobs, checkEnds, endfieldBanners, findOwner, format, mergeBanners, mergeItems, missingArt, orphanArt, ownerless, pastVersion, readBannerPage, versionInTitle, weaponType, WIKI_GAMES, type ArtJob, type Found, type IssueRow, type Kind } from './parse.ts'

const VERSIONS = 'src/games/versions.ts'
const now = Date.now()
const today = new Date(now).toISOString().slice(0, 10)

async function json<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'gacha-tracker-import/1.0' }, signal: AbortSignal.timeout(90_000) })
      if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`)
      return (await r.json()) as T
    } catch (e) {
      if (attempt === 3) throw e
      await new Promise((done) => setTimeout(done, 3000 * attempt))
    }
  }
}

interface Pages {
  query?: { pages: Record<string, { title: string; revisions?: { slots: { main: { '*': string } } }[] }> }
}
const REVISIONS = 'format=json&action=query&prop=revisions&rvprop=content&rvslots=main'
const readPages = (r: Pages): WikiPage[] => Object.values(r.query?.pages ?? {}).map((p) => ({ title: p.title, text: p.revisions?.[0]?.slots.main['*'] ?? '' }))
const pagesNamed = async (api: string, titles: string[]) => readPages(await json<Pages>(`${api}?${REVISIONS}&redirects=1&titles=${encodeURIComponent(titles.join('|'))}`))

/** What a game's sources gave: its banners, and the version that's out. */
interface Read {
  found: Found[]
  /** Lists that come ready-made, in place of the ones in the file. */
  extra?: Partial<PullData>
  version?: { number: string; start: string }
  problems: string[]
  log: string[]
}
interface Game {
  top: number
  /** The wiki, for the pages of new weapons. */
  api: string
  /** Whether banner pages list everything the banner can give. */
  pools: boolean
  read: () => Promise<Read>
}

/** A HoYo game: the wiki's newest banner pages, checked with the in-game notices, which also name the version. `small`: more categories, with only a few banners in them. */
function hoyoGame(id: string, wiki: string, categories: Record<Kind, string>, board: string, small: [Kind, string][] = []): Game {
  const api = `https://${wiki}.fandom.com/api.php`
  const notice = (what: string) => `https://${board.replace('?', `/announcement/api/${what}?`)}&lang=en&platform=pc&level=60&uid=100000000&channel_id=1`
  const newest = async (type: Kind, category = categories[type], fewest = 10) => {
    const pages = readPages(
      await json<Pages>(`${api}?${REVISIONS}&generator=categorymembers&gcmnamespace=0&gcmsort=timestamp&gcmdir=desc&gcmlimit=50&gcmtitle=${encodeURIComponent(`Category:${category}`)}`),
    )
    const found = pages.flatMap((p) => readBannerPage(p, type, WIKI_GAMES[id]) ?? [])
    if (found.length < fewest) throw new Error(`only ${found.length} banners in ${category} on the wiki: has its layout changed?`)
    return found
  }
  const notices = async () => {
    type Group = { list: Notice[] }
    type Content = { ann_id: number; content: string }
    const [list, content] = await Promise.all([
      json<{ data: { list: Group[]; pic_list?: { type_list: Group[] }[] } }>(notice('getAnnList')),
      json<{ data: { list: Content[]; pic_list?: Content[] } }>(notice('getAnnContent')),
    ])
    const texts = new Map([...content.data.list, ...(content.data.pic_list ?? [])].map((c) => [c.ann_id, noticeText(c.content)]))
    const all = [...list.data.list, ...(list.data.pic_list ?? []).flatMap((p) => p.type_list)].flatMap((g) => g.list)
    return all.map((n) => ({ ...n, title: noticeText(n.title).trim(), text: texts.get(n.ann_id ?? 0) ?? '' }))
  }
  return {
    top: WIKI_GAMES[id].top,
    api,
    pools: true,
    read: async () => {
      const [characters, weapons, official, ...more] = await Promise.all([
        newest('character'),
        newest('weapon'),
        notices().catch((e: unknown) => {
          console.warn(`The in-game notices couldn't be read, so end dates and the version weren't checked: ${String(e)}`)
          return []
        }),
        ...small.map(([type, category]) => newest(type, category, 1)),
      ])
      const found = [...characters, ...weapons, ...more.flat()]
      const checked = checkEnds(found.map((f) => f.banner), official, today)
      // Each game words the title a little differently; patchNotes knows them by Genshin's subtitle.
      const isNotes = (n: Notice) => /^Version .+ Update (Details|Announcement)$/.test(n.title)
      const patch = patchNotes(official.map((n) => ({ ...n, subtitle: isNotes(n) ? 'Version X Update Details' : '' })), now)
      const number = versionInTitle(official.find((n) => n.ann_id === patch?.id)?.title ?? '')
      if (official.length && !number) checked.problems.push("The patch notes weren't found on the notice board, so a new version may be missing.")
      return {
        found: found.map((f, i) => ({ ...f, banner: checked.banners[i] })),
        version: number && patch ? { number, start: patch.start.slice(0, 10) } : undefined,
        problems: checked.problems,
        log: checked.log,
      }
    },
  }
}

const ENDFIELD = 'https://endfield.wiki.gg/api.php'
const endfield: Game = {
  top: 6,
  api: ENDFIELD,
  pools: false,
  read: async () => {
    // Character banners are on a page per year, by start. A new year's page may take a while to appear.
    // Weapon issues are in a table of their own.
    const year = Number(today.slice(0, 4))
    const years = [year - 1, year].filter((y) => y >= 2026)
    const [pages, issues, versions] = await Promise.all([
      pagesNamed(ENDFIELD, years.map((y) => `Headhunting/Banners/${y}`)),
      json<{ cargoquery: { title: IssueRow }[] }>(`${ENDFIELD}?format=json&action=cargoquery&tables=Issues&fields=Name,Type,Image,WeaponsFeatured,Weapons6Star,AsiaStartTime,AsiaEndTime,AmeuStartTime,AmeuEndTime&order_by=${encodeURIComponent('AsiaStartTime DESC')}&limit=500`),
      json<{ cargoquery: { title: { VersionNumber: string; StartTime: string; EndTime: string } }[] }>(`${ENDFIELD}?format=json&action=cargoquery&tables=Versions&fields=VersionNumber,StartTime,EndTime&order_by=${encodeURIComponent('StartTime DESC')}&limit=10`),
    ])
    const found = endfieldBanners(pages.map((p) => p.text).join('\n'), issues.cargoquery.map((r) => r.title), today)
    // Each comes from a place of its own, so the other one still working says nothing.
    for (const [type, what] of [['character', 'character banners'], ['weapon', 'weapon issues']]) {
      const count = found.filter((f) => f.banner[0] === type).length
      if (count < 5) throw new Error(`only ${count} ${what} on the wiki: has its layout changed?`)
    }
    const problems = pages.some((p) => p.text === '' && p.title.endsWith(String(year))) && today.slice(5) > '01-20' ? [`Endfield's wiki has no banner page for ${year}: has it moved?`] : []
    problems.push(...pastVersion(found, issues.cargoquery.map((r) => r.title), versions.cargoquery.map((v) => v.title), today))
    // UTC, after maintenance in Asia. The list has always used Asia's day.
    const out = versions.cargoquery.map((v) => v.title).find((v) => Date.parse(`${v.StartTime.replace(' ', 'T')}Z`) <= now)
    return { found, version: out?.VersionNumber ? { number: out.VersionNumber, start: out.StartTime.slice(0, 10) } : undefined, problems, log: [] }
  },
}

const ARKNIGHTS = 'https://arknights.wiki.gg/api.php'
const ARKNIGHTS_DATA = 'https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/en/gamedata/excel'
const arknights: Game = {
  top: 6,
  api: ARKNIGHTS,
  pools: false,
  read: async () => {
    const year = Number(today.slice(0, 4))
    // The next year's page can be there before its first day.
    const years = [year - 1, year, year + 1].filter((y) => y >= 2026)
    const [gacha, characters, pages, series, standard] = await Promise.all([
      json<{ gachaPoolClient: Pool[] }>(`${ARKNIGHTS_DATA}/gacha_table.json`),
      json<Record<string, Operator>>(`${ARKNIGHTS_DATA}/character_table.json`),
      pagesNamed(ARKNIGHTS, years.map((y) => `Headhunting/Banners/${y}`)),
      pagesNamed(ARKNIGHTS, ['Operator/Limited']),
      json<{ query: { categorymembers: { title: string }[] } }>(`${ARKNIGHTS}?format=json&action=query&list=categorymembers&cmlimit=500&cmtitle=${encodeURIComponent('Category:Standard Headhunting Operators')}`),
    ])
    const { found, extra, problems } = arknightsBanners(gacha.gachaPoolClient, characters, pages.map((p) => p.text).join('\n'), standard.query.categorymembers.map((m) => m.title), series.map((p) => p.text).join('\n'), today)
    if (found.length < 10) throw new Error(`only ${found.length} banners found: has the game's data changed?`)
    for (const [pool, names] of Object.entries(extra.midPools!)) if (names.length < 20) throw new Error(`only ${names.length} 5★s in the ${pool} pool`)
    for (const [pool, names] of Object.entries(extra.topPools!)) if (names.length < 20) throw new Error(`only ${names.length} 6★s in the ${pool} pool`)
    return { found, extra, problems, log: [] }
  },
}

const GAMES: Record<string, Game> = {
  genshin: hoyoGame('genshin', 'genshin-impact', { character: 'Character Event Wishes', weapon: 'Weapon Event Wishes' }, 'sg-hk4e-api.hoyoverse.com/common/hk4e_global?game=hk4e&game_biz=hk4e_global&bundle_id=hk4e_global&region=os_usa'),
  hsr: hoyoGame('hsr', 'honkai-star-rail', { character: 'Character Event Warps', weapon: 'Light Cone Event Warps' }, 'sg-hkrpg-api.hoyoverse.com/common/hkrpg_global?game=hkrpg&game_biz=hkrpg_global&bundle_id=hkrpg_global&region=prod_official_usa', [['character', 'Character Collaboration Warps'], ['weapon', 'Light Cone Collaboration Warps']]),
  zzz: hoyoGame('zzz', 'zenless-zone-zero', { character: 'Exclusive Channel Signal Searches', weapon: 'W-Engine Channel Signal Searches' }, 'sg-announcement-static.hoyoverse.com/common/nap_global?game=nap&game_biz=nap_global&bundle_id=nap_global&region=prod_gf_us'),
  endfield,
  arknights,
}

/** Finds who new weapons belong to. */
async function addOwners(id: string, game: Game, data: PullData, problems: string[]) {
  const missing = ownerless(data)
  if (!missing.length) return
  const others = id === 'genshin' ? data.banners.filter((b) => b[0] !== 'weapon' && data.banners.some((w) => w[1] === b[1] && w[3].some((n) => missing.includes(n)))).flatMap((b) => b[3]) : []
  const pages = id === 'endfield' ? [] : await pagesNamed(game.api, [...new Set([...missing, ...others])].slice(0, 50))
  const text = (name: string) => pages.find((p) => p.title === name)?.text ?? ''
  const types = Object.fromEntries([...missing, ...others].flatMap((n) => (weaponType(text(n)) ? [[n, weaponType(text(n))!]] : [])))
  for (const weapon of missing) {
    const owner = findOwner(data, weapon, text(weapon), id === 'genshin' ? types : {})
    if (!owner) problems.push(`${weapon}: whose signature weapon is it? Add it to "owners" in src/games/pulldata/${id}.json.`)
    else {
      console.log(`Owner: ${weapon} is ${owner}'s`)
      data.owners = Object.fromEntries(Object.entries({ ...data.owners, [weapon]: owner }).sort(([a], [b]) => (a < b ? -1 : 1)))
    }
  }
}

async function update(id: string, game: Game): Promise<string[]> {
  const path = `src/games/pulldata/${id}.json`
  const old = JSON.parse(readFileSync(path, 'utf8')) as PullData
  const read = await game.read()
  const merged = mergeBanners(old.banners, read.found.map((f) => f.banner), today)
  // Only from banners that are in the list.
  const used = read.found.filter((f) => merged.banners.some((b) => b[0] === f.banner[0] && b[1] === f.banner[1] && b[5] === f.banner[5]))
  const items = mergeItems({ ...old, banners: merged.banners }, used, game.top, game.pools)
  const problems = [...read.problems, ...merged.problems, ...items.problems]
  Object.assign(items.data, read.extra)
  await addOwners(id, game, items.data, problems)
  for (const l of [...read.log, ...merged.log, ...items.log]) console.log(l)
  if (read.version) {
    const { file, problem } = addVersion(readFileSync(VERSIONS, 'utf8'), id, read.version.number, read.version.start, today)
    if (problem) problems.push(problem)
    else writeFileSync(VERSIONS, file)
    console.log(`Version ${read.version.number}, since ${read.version.start}.`)
  }
  writeFileSync(path, format(items.data))

  const folder = `src/assets/banners/${id}`
  const have = new Set(existsSync(folder) ? readdirSync(folder).map((f) => f.replace(/\.webp$/, '')) : [])
  for (const f of orphanArt(merged.banners, have)) {
    rmSync(`${folder}/${f}.webp`)
    console.log(`Removed the art of a banner that's gone: ${f}`)
  }
  art.push(...artJobs(id, merged.banners, read.found, have, today))
  problems.push(...missingArt(merged.banners, have, today))
  console.log(`${read.found.length} banners read, ${merged.banners.length} in the list.`)
  return problems.map((p) => `${id}: ${p}`)
}

const art: ArtJob[] = []
const problems: string[] = []
const failed: string[] = []
const only = process.argv.slice(2)
for (const [id, game] of Object.entries(GAMES).filter(([g]) => !only.length || only.includes(g))) {
  console.log(`\n== ${id}`)
  try {
    problems.push(...(await update(id, game)))
  } catch (e) {
    failed.push(`${id}: ${String(e)}`)
  }
}
mkdirSync('tmp', { recursive: true })
writeFileSync('tmp/banner-art-jobs.json', JSON.stringify(art, null, 2))
if (art.length) console.log(`\nPictures to get: ${art.map((a) => a.file).join(', ')}`)
writeFileSync('tmp/banners-problems.md', problems.map((p) => `- ${p}\n`).join(''))
writeFileSync('tmp/banners-failed.txt', failed.map((f) => `${f}\n`).join(''))
if (problems.length) console.log(`\nNeeds a look:\n${problems.join('\n')}`)
if (failed.length) console.error(`\nCouldn't be updated:\n${failed.join('\n')}`)
