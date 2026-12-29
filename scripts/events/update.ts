// Keeps the event lists up to date. Run by .github/workflows/events.yml every day, or by hand:
// `node scripts/events/update.ts`. Three to six requests per game: the wiki's event list, those
// events' pages, the official in-game notices (for end dates), and for HSR and ZZZ a few extras.
// Endfield's come from its patch notes and the wiki's event table, Arknights' from the game's data
// files (about 70 MB before compression) and the wiki. The rules are in docs/EVENTS.md.
//
// A game whose wiki can't be read keeps its list, and is named in tmp/events-failed.txt. What needs
// a person goes in tmp/events-problems.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { GameEvent, MovedReset, TaskSeries } from '../../src/games/events/types.ts'
import type { Round } from '../../src/games/events/rounds.ts'
import { ZZZ_CYCLES } from '../../src/games/events/zzz-cycles.ts'
import { gameEvents, keepWikiEvents, noticePeriod, sameEvent, wikiOnly as arknightsWikiOnly, wikiRows, type Activity, type GameData } from './arknights.ts'
import { bulletinLines, endfieldNotes, endfieldPatch, eventNotice, keepOld, latestNotes, sortEventNotice, splitSeasons, warStages, wikiOnly, type Bulletin, type WikiEvent, type WikiVersion } from './endfield.ts'
import { addHsrRewards, arbitrationTheme, hsrSeasons, mergeNotes, mergeRounds, noteLines, notesEvents, roundsInNotes, roundsOnHsrCalendar, sortHsrEvent, storyInNotes as hsrStory, type HsrCalendar } from './hsr.ts'
import { hi3Notes, hi3Patch, htmlLines, keepUnread, latestPatchNotes, notesOnly, pageVersion, previewStarts, sortHi3Event, type NewsItem } from './hi3.ts'
import { saysNothing } from '../../src/games/events/names.ts'
import { noticeText, patchNotes } from './notes.ts'
import { applyNotices, isOver, listedEvents, nextList, plain, sortEvent, type Notice, type Sorted, type WikiPage } from './parse.ts'
import { taskProblems, tasksInNotes, tasksOnWiki } from './tasks.ts'
import { addRewards, enigmaSeason, movedInNotes, movedResets, roundsOnCalendar, roundsOnWiki, seasonPhases, sortZzzEvent, storyInNotes as zzzStory, type Calendar } from './zzz.ts'

async function read(url: string, seconds = 20): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'gacha-tracker-import/1.0' }, signal: AbortSignal.timeout(seconds * 1000) })
      if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`)
      return await r.text()
    } catch (e) {
      if (attempt === 3) throw e
      await new Promise((done) => setTimeout(done, 3000 * attempt))
    }
  }
}

const json = async <T>(url: string, seconds?: number) => JSON.parse(await read(url, seconds)) as T

const now = Date.now()

interface Pages {
  query?: { pages: Record<string, { title: string; revisions?: { slots: { main: { '*': string } } }[] }> }
  continue?: Record<string, string>
}
const REVISIONS = 'action=query&prop=revisions&rvprop=content&rvslots=main'
const readPages = (r: Pages): WikiPage[] => Object.values(r.query?.pages ?? {}).map((p) => ({ title: p.title, text: p.revisions?.[0]?.slots.main['*'] ?? '' }))

/** The events in the tables of the wiki's Event page, and those under "Permanent" that match. */
async function fromEventPage(wiki: string, permanent?: RegExp): Promise<WikiPage[]> {
  const page = await json<{ parse?: { text: { '*': string } } }>(`${wiki}action=parse&prop=text&redirects=1&page=Event`)
  const html = page.parse?.text['*'] ?? ''
  const titles = [...listedEvents(html), ...(permanent ? listedEvents(html, ['Permanent']).filter((t) => permanent.test(t)) : [])]
  // The wiki takes 50 pages per request.
  if (titles.length > 50) throw new Error(`${titles.length} events listed, which can't be right: has the page changed?`)
  return titles.length ? readPages(await json<Pages>(`${wiki}${REVISIONS}&redirects=1&titles=${encodeURIComponent(titles.join('|'))}`)) : []
}

/** The events in the wiki's own categories. */
async function fromCategories(wiki: string): Promise<WikiPage[]> {
  const pages = new Map<string, WikiPage>()
  for (const category of ['Ongoing Events', 'Upcoming Events']) {
    let more: Record<string, string> | undefined = {}
    for (let request = 1; more; request++) {
      if (request > 5) throw new Error(`"${category}" has too many events to be right`)
      const r: Pages = await json<Pages>(
        `${wiki}${REVISIONS}&generator=categorymembers&gcmnamespace=0&gcmlimit=50&gcmtitle=${encodeURIComponent(`Category:${category}`)}&${new URLSearchParams(more)}`,
      )
      for (const p of readPages(r)) if (p.text || !pages.has(p.title)) pages.set(p.title, p)
      more = r.continue
    }
    if (category === 'Ongoing Events' && !pages.size) break
  }
  return [...pages.values()]
}

/** A game read from its wiki's event pages. */
interface Game {
  id: string
  pages: () => Promise<WikiPage[]>
  sort: (page: WikiPage) => Sorted
  notices: string
  /** What the game needs besides the wiki's events: gets the list so far, returns the whole list. */
  finish?: (events: GameEvent[], from: { pages: WikiPage[]; notices: Notice[]; old: GameEvent[]; problems: string[] }) => Promise<GameEvent[]>
}

/** A source that's nice to have: without it, the job goes on with what it saved before. */
async function optional<T>(what: string, read: Promise<T>): Promise<T | undefined> {
  try {
    return await read
  } catch (e) {
    console.warn(`${what} couldn't be read: ${String(e)}`)
    return undefined
  }
}

const ZZZ_WIKI = 'https://zenless-zone-zero.fandom.com/api.php?format=json&'
const ZZZ_NOTICES = (what: string) =>
  `https://sg-announcement-static.hoyoverse.com/common/nap_global/announcement/api/${what}?game=nap&game_biz=nap_global&bundle_id=nap_global&region=prod_gf_us&lang=en&platform=pc&level=60&uid=100000000&channel_id=1`
const ZZZ_RESETS = 'src/games/events/zzz-resets.json'

/** Adds Operation Bagel's season and missing rewards, and saves resets that aren't on schedule. */
const finishZzz: Game['finish'] = async (events, { pages, notices, old, problems }) => {
  const [contents, seasons, calendar] = await Promise.all([
    optional('The patch notes', json<{ data: { list: { ann_id: number; content: string }[] } }>(ZZZ_NOTICES('getAnnContent'))),
    optional("The wiki's season page", json<Pages>(`${ZZZ_WIKI}${REVISIONS}&titles=${encodeURIComponent('Enigma of the Labyrinth/Seasons')}`)),
    optional('The event calendar', json<Calendar>('https://api.ennead.cc/mihoyo/zenless/calendar')),
  ])
  const isSeason = (e: GameEvent) => e.name === 'Season commissions' || e.name.endsWith(': season missions')
  const before = old.filter((e) => isSeason(e) && Date.parse(e.end ?? '') > now)
  const patch = patchNotes(notices, now)
  const notes = noticeText(contents?.data.list.find((n) => n.ann_id === patch?.id)?.content ?? '')
  const phases = seasonPhases(readPages(seasons ?? {})[0]?.text ?? '') || before.find((e) => e.phases)?.phases || 6
  const season = patch && notes ? enigmaSeason(patch, notes, phases) : before
  if (season.length === 1) console.log('No side mode found for this season.')

  const story = patch && notes ? zzzStory(patch, notes) : old.filter((e) => e.section === 'story' && !isOver(e, now))
  if (patch && notes && !story.length) problems.push("No main story found in ZZZ's patch notes: has their layout changed?")

  const saved = JSON.parse(readFileSync(ZZZ_RESETS, 'utf8')) as MovedReset[]
  const moved = movedResets(ZZZ_CYCLES, saved, [...movedInNotes(notes), ...roundsOnWiki(pages), ...roundsOnCalendar(calendar ?? {})], now)
  writeFileSync(ZZZ_RESETS, moved.length ? `[\n${moved.map((m) => `  ${JSON.stringify(m)}`).join(',\n')}\n]\n` : '[]\n')
  for (const m of moved) console.log(`Off schedule: ${m.name} due ${m.from} is at ${m.to}`)
  return addRewards([...story, ...events, ...season], calendar ?? {}, old)
}

const HSR_NOTICES = (what: string) =>
  `https://sg-hkrpg-api.hoyoverse.com/common/hkrpg_global/announcement/api/${what}?game=hkrpg&game_biz=hkrpg_global&bundle_id=hkrpg_global&region=prod_official_usa&lang=en&platform=pc&level=60&uid=100000000&channel_id=1`
const HSR_ROUNDS = 'src/games/events/hsr-rounds.json'

/** Adds what the patch notes list, the seasons and rewards, and saves the end game rounds. */
const finishHsr: Game['finish'] = async (events, { pages, notices, old, problems }) => {
  const [contents, calendar] = await Promise.all([
    json<{ data: { list: { ann_id: number; content: string }[] } }>(HSR_NOTICES('getAnnContent')),
    optional('The event calendar', json<HsrCalendar>('https://api.ennead.cc/mihoyo/starrail/calendar')),
  ])
  // Here the full title is in the notice's title.
  const board = notices.map((n) => ({ ...n, subtitle: n.title }))
  const dates = patchNotes(board, now)
  const version = /^Version (\d+\.\d+)/.exec(board.find((n) => n.ann_id === dates?.id)?.title ?? '')?.[1]
  const lines = noteLines(contents.data.list.find((n) => n.ann_id === dates?.id)?.content ?? '')
  // They're the main list, so without them the last list stays.
  if (!dates || !version || !lines.length) throw new Error("the patch notes aren't on the notice board")
  const patch = { version, start: dates.start, end: dates.end }
  const listed = notesEvents(lines, patch)
  if (!listed.length) throw new Error('no events found in the patch notes: has their layout changed?')
  const merged = mergeNotes(listed, events, pages, now)
  for (const l of merged.log) console.log(l)

  const story = hsrStory(lines, patch)
  if (!story.length) problems.push(`No main story found in the notes of ${version}: has their layout changed?`)

  const { rounds, unknown } = roundsInNotes(lines, patch)
  if (!rounds.length) problems.push(`No end game rounds found in the notes of ${version}: has their layout changed? The usual schedule is used.`)
  for (const m of unknown) problems.push(`"${m}" in the notes of ${version} looks like a new end game mode. Left out until it's added.`)
  const saved = mergeRounds(rounds, roundsOnHsrCalendar(calendar ?? {}), JSON.parse(readFileSync(HSR_ROUNDS, 'utf8')) as Round[])
  writeFileSync(HSR_ROUNDS, saved.length ? `[\n${saved.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n]\n` : '[]\n')

  const arbitration: GameEvent = { name: 'Anomaly Arbitration', section: 'endgame', start: patch.start, end: patch.end, reward: arbitrationTheme(lines) }
  return [...story, ...addHsrRewards(merged.events, calendar ?? {}, listed, old), arbitration, ...hsrSeasons(pages, patch, old, now)]
}

const ENDFIELD_NEWS = 'https://web-news.gryphline.com/api/bulletin'
const ENDFIELD_LANG = 'lang=en-us&code=arknights_endfield_official'
const readBulletin = async (cid: string) => bulletinLines((await json<{ data: { data: string } }>(`${ENDFIELD_NEWS}/${encodeURIComponent(cid)}?${ENDFIELD_LANG}`)).data.data)
const endfieldTable = async <T>(table: string, fields: string, order: string) =>
  (
    await json<{ cargoquery: { title: T }[] }>(
      `https://endfield.wiki.gg/api.php?format=json&action=cargoquery&limit=500&tables=${table}&fields=${fields}&order_by=${encodeURIComponent(`${order} DESC`)}`,
    )
  ).cargoquery.map((r) => r.title)

/** Endfield's list, from the patch notes first. */
async function listEndfield(old: GameEvent[], problems: string[]): Promise<GameEvent[]> {
  const news = (await json<{ data: { list: Bulletin[] } }>(`${ENDFIELD_NEWS}?${ENDFIELD_LANG}&page=1&pageSize=20`)).data.list
  const notes = latestNotes(news)
  if (!notes) throw new Error("the patch notes aren't in the news feed")
  const [lines, rows, versions, war] = await Promise.all([
    readBulletin(notes.cid),
    optional("The wiki's events", endfieldTable<WikiEvent>('Events', 'Event,Type,AmeuStartTime,AmeuEndTime', 'AmeuStartTime')),
    optional("The wiki's versions", endfieldTable<WikiVersion>('Versions', 'Version,NewsNumber,StartTime,EndTime', 'StartTime')),
    optional("The wiki's Echoes of War page", json<Pages>(`https://endfield.wiki.gg/api.php?format=json&${REVISIONS}&titles=Echoes_of_War`)),
  ])
  const patch = endfieldPatch(lines, versions?.find((v) => v.NewsNumber === notes.cid || notes.title.startsWith(`[${v.Version}]`)))
  if (!patch) throw new Error("the patch's start wasn't found")
  const listed = endfieldNotes(lines, patch)
  if (!listed.events.length) throw new Error('no events found in the patch notes: has their layout changed?')
  const extra = wikiOnly(rows ?? [], listed.names, patch, now)

  const known = [...listed.names, ...extra.events.map((e) => e.name)]
  const single: GameEvent[] = []
  for (const b of news.filter((n) => n.displayTime * 1000 >= Date.parse(patch.start) - 7 * 86_400_000)) {
    const about = eventNotice(b)
    if (!about || known.includes(about.name)) continue
    const event = sortEventNotice(about.name, about.kind, (await optional(b.title, readBulletin(b.cid))) ?? [], patch)
    if (event) single.push(event)
  }
  for (const l of [...listed.log, ...extra.log]) console.log(l)
  problems.push(...listed.problems, ...extra.problems)
  const stages = warStages(war ? (readPages(war)[0]?.text ?? '') : '')
  if (war && !Object.keys(stages).length) problems.push("Echoes of War: no stages found on the wiki's page: has its layout changed?")
  return keepOld(splitSeasons([...listed.events, ...extra.events, ...single], stages, old), old, !!rows && !!versions, now).filter((e) => !isOver(e, now))
}

const ARKNIGHTS_WIKI = 'https://arknights.wiki.gg/api.php?format=json&'
/** A data file of the global game, from a copy that fans keep up to date. The big ones take a while. */
const arknightsData = <T>(file: string) => json<T>(`https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/en/gamedata/excel/${file}.json`, 90)

async function readArknightsData(): Promise<GameData> {
  const [activity, crisis, stage, campaign, roguelike, gacha] = await Promise.all([
    arknightsData<{ basicInfo: Record<string, Activity> }>('activity_table'),
    arknightsData<{ seasonInfoDataMap: GameData['contracts'] }>('crisis_v2_table'),
    arknightsData<{ stages: GameData['stages']; forceOpenTable: GameData['supplies'] }>('stage_table'),
    arknightsData<{ campaignRotateStageOpenTimes: GameData['annihilation'] }>('campaign_table'),
    arknightsData<{ topics: Record<string, { name: string; startTime: number }>; details: Record<string, { updates: GameData['strategies'][string]['updates'] }> }>('roguelike_topic_table'),
    arknightsData<{ gachaPoolClient: GameData['banners']; freeGacha: GameData['freePulls'] }>('gacha_table'),
  ])
  return {
    activities: activity.basicInfo,
    contracts: crisis.seasonInfoDataMap,
    supplies: stage.forceOpenTable,
    stages: stage.stages,
    annihilation: campaign.campaignRotateStageOpenTimes,
    strategies: Object.fromEntries(Object.entries(roguelike.topics).map(([id, t]) => [id, { name: t.name, startTime: t.startTime, updates: roguelike.details[id].updates }])),
    banners: gacha.gachaPoolClient,
    freePulls: gacha.freeGacha,
  }
}

/** Arknights' list: the game's data, then what only the wiki has, with those dates checked against the official notices. */
async function listArknights(old: GameEvent[], problems: string[]): Promise<GameEvent[]> {
  const [data, table] = await Promise.all([
    readArknightsData(),
    optional("The wiki's events", json<{ parse?: { wikitext: { '*': string } } }>(`${ARKNIGHTS_WIKI}action=parse&prop=wikitext&page=Event`)),
  ])
  if (!Object.keys(data.activities).length) throw new Error("the game's event list is empty: has the file changed?")
  const game = gameEvents(data, now)
  const rows = wikiRows(table?.parse?.wikitext['*'] ?? '')
  if (table && !rows.length) problems.push("No events found on the wiki's Event page: has its layout changed? Upcoming events may be missing.")
  for (const l of game.log) console.log(l)
  problems.push(...game.problems)
  if (!rows.length) return [...game.events, ...keepWikiEvents(old, game.events, now)]

  const missing = rows.filter((r) => !game.events.some((e) => sameEvent(r, e)) && !(r.end && Date.parse(r.end) <= now))
  const pages = missing.length ? await optional("The wiki's event pages", json<Pages>(`${ARKNIGHTS_WIKI}${REVISIONS}&titles=${encodeURIComponent(missing.slice(0, 50).map((r) => r.name).join('|'))}`)) : undefined
  // Without the pages the kinds would change for a day.
  if (missing.length && !pages) return [...game.events, ...keepWikiEvents(old, game.events, now)]
  const wiki = arknightsWikiOnly(rows, game.events, Object.fromEntries(readPages(pages ?? {}).map((p) => [p.title, p.text])), now)
  problems.push(...wiki.problems)

  const board = await optional('The in-game notices', json<{ announceList: { title: string; webUrl: string }[] }>('https://ark-us-static-online.yo-star.com/announce/Android/announcement.meta.json'))
  for (const e of wiki.events) {
    const notice = board?.announceList.find((n) => plain(n.title.replace(/ (Open|Rerun)$/i, '')) === plain(e.name))
    if (!notice?.webUrl.startsWith('https://ark-us-static-online.yo-star.com/')) continue
    const dates = noticePeriod((await optional(notice.title, read(notice.webUrl))) ?? '')
    // A notice left over from an earlier run says nothing about this one.
    if (!dates || Math.abs(Date.parse(dates.start) - Date.parse(e.start)) > 7 * 86_400_000) continue
    if (dates.start !== e.start || dates.end !== e.end) console.log(`Corrected: ${e.name} is ${dates.start} to ${dates.end} (the wiki says ${e.start} to ${e.end ?? 'nothing'})`)
    Object.assign(e, dates)
  }
  return [...game.events, ...wiki.events]
}

const HI3_WIKI = 'https://honkaiimpact3.fandom.com/api.php?format=json&'
const HI3_NEWS = 'https://sg-public-api-static.hoyoverse.com/content_v2_user/app/5fcd2aa439ca4aea/getContentList?iPage=1&iPageSize=10&sLangKey=en-us&iChanId=514'
const HOYOLAB = 'https://bbs-api-os.hoyolab.com/community/post/wapi/'

/** The wiki's newest event pages. Its lists of events are out of date, but each event gets a page. */
async function newestHi3Pages(): Promise<WikiPage[]> {
  const pages: WikiPage[] = []
  let more: Record<string, string> | undefined = {}
  for (let request = 1; more && request <= 2; request++) {
    const r: Pages = await json<Pages>(
      `${HI3_WIKI}${REVISIONS}&generator=categorymembers&gcmtitle=Category:Events&gcmnamespace=0&gcmsort=timestamp&gcmdir=desc&gcmlimit=50&${new URLSearchParams(more)}`,
    )
    pages.push(...readPages(r))
    more = r.continue
  }
  return pages
}

/** The official post with start dates, which only some patches have. */
async function hi3Preview(version: string): Promise<string[]> {
  type Post = { post: { post_id: string; subject: string; content: string } }
  const posts = (await json<{ data: { list: Post[] } }>(`${HOYOLAB}userPost?uid=147839994&size=50`)).data.list
  const post = posts.find((p) => p.post.subject.includes('Update Content Preview') && p.post.subject.includes(`v${version}`))
  return post ? htmlLines((await json<{ data: { post: Post } }>(`${HOYOLAB}getPostFull?post_id=${encodeURIComponent(post.post.post_id)}`)).data.post.post.content) : []
}

/** HI3's list: the wiki's pages, then what only the patch notes have. */
async function listHi3(old: GameEvent[], problems: string[]): Promise<GameEvent[]> {
  const [pages, news] = await Promise.all([newestHi3Pages(), optional('The patch notes', json<{ data: { list: NewsItem[] } }>(HI3_NEWS))])
  if (!pages.length) throw new Error("the wiki's event list is empty: has the page changed?")
  const post = latestPatchNotes(news?.data.list ?? [])
  const lines = htmlLines(post?.sContent ?? '')
  const patch = post && hi3Patch(lines, post.dtStartTime)

  const events: GameEvent[] = []
  for (const p of pages) {
    const sorted = sortHi3Event(p)
    if ('event' in sorted) {
      if (isOver(sorted.event, now)) continue
      events.push(sorted.event)
      if (sorted.unknownGroup) problems.push(`${p.title}: new kind of event, "${sorted.unknownGroup}". Shown under ${sorted.event.section} until it has a rule.`)
      // Old pages have dates in other styles.
    } else if ('problem' in sorted) {
      if (patch && Number(pageVersion(p)) >= Number(patch.version)) problems.push(`${sorted.problem}. Left out.`)
    } else console.log(`Hidden: ${p.title} (${sorted.hidden})`)
  }
  const kept = keepUnread(events, old, pages, now)
  if (!patch) {
    if (news) problems.push("HI3's patch notes couldn't be read: has their layout changed? Only the wiki's events are updated.")
    return [...events, ...kept, ...old.filter((o) => o.startUnknown && !isOver(o, now))]
  }

  const listed = hi3Notes(lines, patch)
  if (!listed.length) problems.push(`No events found in HI3's notes of ${patch.version}: has their layout changed?`)
  // One person makes all these pages, so notice when they stop.
  if (now > Date.parse(patch.start) + 3 * 86_400_000 && !pages.some((p) => pageVersion(p) === patch.version))
    problems.push(`HI3's wiki has no event pages for ${patch.version} yet, so only the main events from the patch notes are shown.`)
  const preview = await optional('The event preview', hi3Preview(patch.version))
  const extra = notesOnly(listed, pages, patch, previewStarts(preview ?? [], patch)).filter((e) => !isOver(e, now))
  for (const e of extra) console.log(`Only in the patch notes: ${e.name}`)
  const names = extra.map((e) => e.name)
  return [...events, ...extra, ...kept.filter((k) => !names.includes(k.name))]
}

const GENSHIN_WIKI = 'https://genshin-impact.fandom.com/api.php?format=json&'
const GENSHIN_NOTICES = (what: string) =>
  `https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/${what}?game=hk4e&game_biz=hk4e_global&bundle_id=hk4e_global&region=os_usa&lang=en&platform=pc&level=60&uid=100000000&channel_id=1`
const GENSHIN_TASKS = 'src/games/events/genshin-tasks.json'

/** Adds what the patch notes say about content with one task a week. The events are left as they are. */
const finishGenshin: Game['finish'] = async (events, { notices, problems }) => {
  const saved = JSON.parse(readFileSync(GENSHIN_TASKS, 'utf8')) as TaskSeries[]
  const contents = await optional('The patch notes', json<{ data: { list: { ann_id: number; content: string }[] } }>(GENSHIN_NOTICES('getAnnContent')))
  const patch = patchNotes(notices, now)
  const text = noticeText(contents?.data.list.find((n) => n.ann_id === patch?.id)?.content ?? '')
  let tasks = patch && text ? tasksInNotes(saved, text, patch.start) : saved
  const pages = [...new Set(tasks.flatMap((s) => (s.page && s.parts.some((p) => p.guess) ? [s.page] : [])))]
  if (pages.length) {
    const wiki = await optional('The pages about weekly tasks', json<Pages>(`${GENSHIN_WIKI}${REVISIONS}&titles=${encodeURIComponent(pages.join('|'))}`))
    for (const p of readPages(wiki ?? {})) tasks = tasks.map((s) => (s.page === p.title ? tasksOnWiki(s, p.text) : s))
  }
  if (JSON.stringify(tasks) !== JSON.stringify(saved)) {
    console.log('Weekly tasks changed.')
    writeFileSync(GENSHIN_TASKS, `[\n${tasks.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n]\n`)
  }
  problems.push(...taskProblems(tasks))
  return events
}

const GAMES: (Game | { id: string; list: typeof listEndfield })[] = [
  {
    id: 'genshin',
    pages: () => fromEventPage(GENSHIN_WIKI),
    sort: sortEvent,
    notices: GENSHIN_NOTICES('getAnnList'),
    finish: finishGenshin,
  },
  {
    id: 'hsr',
    pages: () => fromEventPage('https://honkai-star-rail.fandom.com/api.php?format=json&', /^(Currency Wars|Divergent Universe): /),
    sort: sortHsrEvent,
    notices: HSR_NOTICES('getAnnList'),
    finish: finishHsr,
  },
  {
    id: 'zzz',
    pages: () => fromCategories(ZZZ_WIKI),
    sort: sortZzzEvent,
    notices: ZZZ_NOTICES('getAnnList'),
    finish: finishZzz,
  },
  { id: 'endfield', list: listEndfield },
  { id: 'arknights', list: listArknights },
  { id: 'hi3', list: listHi3 },
]

async function readNotices(url: string): Promise<Notice[]> {
  type Group = { list: Notice[] }
  const r = await json<{ data: { list: Group[]; pic_list?: { type_list: Group[] }[] } }>(url)
  const groups = [...r.data.list, ...(r.data.pic_list ?? []).flatMap((p) => p.type_list)]
  return groups.flatMap((g) => g.list).map((n) => ({ ...n, subtitle: n.subtitle.replace(/ Event Details$/, '') }))
}

/** The events of a game read from its wiki's pages. */
async function listFromWiki(game: Game, old: GameEvent[], problems: string[]): Promise<GameEvent[]> {
  const pages = await game.pages()
  if (!pages.length) throw new Error("the wiki's event list is empty: has the page changed?")
  const found: GameEvent[] = []
  for (const p of pages) {
    const sorted = game.sort(p)
    if ('event' in sorted) {
      // Finished events can stay on the wiki's list for a while.
      if (sorted.event.end && Date.parse(sorted.event.end) <= now) continue
      found.push(sorted.event)
      if (sorted.part && !isOver(sorted.part, now)) found.push(sorted.part)
      if (sorted.unknownGroup) problems.push(`${p.title}: new kind of event, "${sorted.unknownGroup}". Shown under in-game limited until it has a rule.`)
    } else if ('problem' in sorted) problems.push(`${sorted.problem}. Left out.`)
    else console.log(`Hidden: ${p.title} (${sorted.hidden})`)
  }

  let notices: Notice[] = []
  try {
    notices = await readNotices(game.notices)
  } catch (e) {
    // Keep end dates that an earlier run corrected; the next run checks them again.
    console.warn(`The in-game notices couldn't be read, so end dates weren't checked: ${String(e)}`)
  }
  const checked = applyNotices(found, notices)
  if (!notices.length) checked.events = checked.events.map((e) => ({ ...e, end: old.find((o) => o.name === e.name && o.start === e.start)?.end ?? e.end }))
  for (const c of checked.changes) console.log(`Corrected: ${c}`)
  console.log(`${pages.length} events on the wiki.`)
  return game.finish ? game.finish(checked.events, { pages, notices, old, problems }) : checked.events
}

/** Updates one game's list. Returns what needs a look. */
async function update(game: (typeof GAMES)[number]): Promise<string[]> {
  const file = `src/games/events/${game.id}.json`
  const problems: string[] = []
  const old = JSON.parse(readFileSync(file, 'utf8')) as GameEvent[]
  const events = 'list' in game ? await game.list(old, problems) : await listFromWiki(game, old, problems)
  const list = nextList(old, events, now)
  for (const e of list) if (!e.cardName && saysNothing(e.name)) problems.push(`"${e.name}" (${game.id}) doesn't say what it's about on the Overview: give it a \`cardName\`.`)
  writeFileSync(file, list.length ? `[\n${list.map((e) => `  ${JSON.stringify(e)}`).join(',\n')}\n]\n` : '[]\n')
  console.log(`${events.length} shown.`)
  return problems
}

const problems: string[] = []
const failed: string[] = []
// `node scripts/events/update.ts hi3` does only that game.
const only = process.argv.slice(2)
for (const game of GAMES.filter((g) => !only.length || only.includes(g.id))) {
  console.log(`\n== ${game.id}`)
  try {
    problems.push(...(await update(game)))
  } catch (e) {
    failed.push(`${game.id}: ${String(e)}`)
  }
}
mkdirSync('tmp', { recursive: true })
writeFileSync('tmp/events-problems.md', problems.map((p) => `- ${p}\n`).join(''))
writeFileSync('tmp/events-failed.txt', failed.map((f) => `${f}\n`).join(''))
if (problems.length) console.log(`\nNeeds a look:\n${problems.join('\n')}`)
if (failed.length) console.error(`\nCouldn't be updated:\n${failed.join('\n')}`)
