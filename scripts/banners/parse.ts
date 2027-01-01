// The rules for keeping the banner lists up to date, explained in docs/BANNERS.md. No fetching here,
// so everything can be tested.
import type { DataBanner, EndNote, PullData } from '../../src/games/pulldata/types.ts'
import { bannerArtKey, TITLED, WEAPON_TYPES } from '../../src/games/bannerartkey.ts'
import { isoTime, patchZone, type WikiPage } from '../events/parse.ts'

export type Kind = 'character' | 'weapon'

export const norm = (s: string) => s.replaceAll('’', "'").replaceAll('&#39;', "'").replace(/\s+/g, ' ').trim()
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const sameList = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|')
/** Sorted like the lists always were: by character code, so capitals come first. */
const sorted = (names: Iterable<string>) => [...new Set(names)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))

/** A moment as it's saved. */
export const moment = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')
/** The banner with the moments it opens and closes, if at least one is known. */
export const withTimes = (b: DataBanner, opens: string, closes: string): DataBanner => (opens || closes ? [b[0], b[1], b[2], b[3], b[4], b[5], b[6] ?? '', [opens, closes]] : b)

// ---- The HoYo wikis: one page per banner ----

/** What a game's wiki calls things. */
export interface WikiGame {
  /** The items on a banner page: field name → kind and rarity. With "_F" added: rate-up. */
  fields: Record<string, { kind: Kind; rarity: number }>
  top: number
  /** Banners the app has as a type of their own, by the page's title or its "type": they have their own pity. */
  own?: Record<string, string>
}
const hoyo = (weapon: string): WikiGame => ({
  fields: {
    character_5: { kind: 'character', rarity: 5 },
    [`${weapon}_5`]: { kind: 'weapon', rarity: 5 },
    character_4: { kind: 'character', rarity: 4 },
    [`${weapon}_4`]: { kind: 'weapon', rarity: 4 },
  },
  top: 5,
})
export const WIKI_GAMES: Record<string, WikiGame> = {
  genshin: hoyo('weapon'),
  hsr: { ...hoyo('lightcone'), own: { 'Character Collaboration': 'collab', 'Light Cone Collaboration': 'collab-cone' } },
  zzz: {
    fields: {
      agent_S: { kind: 'character', rarity: 4 },
      'w-engine_S': { kind: 'weapon', rarity: 4 },
      agent_A: { kind: 'character', rarity: 3 },
      'w-engine_A': { kind: 'weapon', rarity: 3 },
    },
    top: 4,
    own: { 'Exclusive Rescreening': 'rescreening', 'W-Engine Reverberation': 'reverberation' },
  },
}

/** An item a page says can drop. */
export interface Drop {
  name: string
  kind: Kind
  rarity: number
  rateUp: boolean
}
export interface Found {
  banner: DataBanner
  /** The wiki's file name of its picture. */
  image?: string
  drops: Drop[]
}

/** A banner's page. Null for pages without a start date: overviews, and banners not dated yet. */
export function readBannerPage(page: WikiPage, type: Kind, game: WikiGame): Found | null {
  const text = page.text.replace(/<!--[\s\S]*?-->/g, '')
  const fields = new Map([...text.matchAll(/^\|[ \t]*([\w-]+)[ \t]*=[ \t]*(.*)$/gm)].map((m) => [m[1], m[2].trim()]))
  const day = (field: string) => /^\d{4}-\d\d-\d\d/.exec(fields.get(field) ?? '')?.[0] ?? ''
  const start = day('time_start')
  if (!start) return null
  const drops = Object.entries(game.fields).flatMap(([field, about]) =>
    ['_F', ''].flatMap((suffix) =>
      (fields.get(field + suffix) ?? '').split(';').map(norm).filter(Boolean).map((name) => ({ name, ...about, rateUp: suffix === '_F' })),
    ),
  )
  const rateUps = (top: boolean) => drops.filter((d) => d.rateUp && d.kind === type && (d.rarity === game.top) === top).map((d) => d.name)
  const end = day('time_end')
  // Without an offset it's the server's clock. Some hours have one digit.
  const time = (field: string, zone?: (at: string) => string) => {
    const at = (fields.get(field) ?? '').replace(/ (\d:)/, ' 0$1')
    const iso = fields.get('time_known') === 'no' ? undefined : isoTime(at, fields.get(`${field}_offset`) || (zone?.(at) ?? ''))
    return iso ? moment(Date.parse(iso)) : ''
  }
  const title = norm(page.title.split('/')[0])
  const banner: DataBanner = [game.own?.[title] ?? game.own?.[fields.get('type') ?? ''] ?? type, start, end, rateUps(true), rateUps(false), title]
  if (!end) banner.push('unknown')
  const image = norm(fields.get('image') ?? '')
  const timed = withTimes(banner, time('time_start'), time('time_end', patchZone))
  return image ? { banner: timed, drops, image } : { banner: timed, drops }
}

/** Corrects end dates with the game's own notices, and says which ones they contradict. */
export function checkEnds(banners: DataBanner[], notices: { title: string; text: string }[], today: string): { banners: DataBanner[]; log: string[]; problems: string[] } {
  const log: string[] = []
  const problems: string[] = []
  const checked = banners.map((b): DataBanner => {
    if (b[1] > addDays(today, 1) || (b[2] && b[2] < today)) return b
    const mentions = notices.filter((n) => norm(`${n.title} ${n.text}`).includes(`"${b[5]}`))
    const ends = new Set(mentions.flatMap((n) => [...n.text.matchAll(/[–—-]\s*(\d{4})\/(\d\d)\/(\d\d) \d\d:\d\d/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`)).filter((d) => d > b[1]))
    if (!ends.size || ends.has(b[2])) return b
    const about = `${b[5]} (${b[3].join(', ')}), from ${b[1]}`
    if (ends.size === 1) {
      const [end] = ends
      log.push(`${about}: ends ${end} according to the game's notice, not ${b[2] || 'unknown'}`)
      // The notice doesn't say which clock its time is on.
      return withTimes([b[0], b[1], end, b[3], b[4], b[5]], b[7]?.[0] ?? '', '')
    }
    problems.push(`${about}: the wiki has its end on ${b[2] || 'no date'}, the game's notice only mentions ${[...ends].sort().join(', ')}.`)
    return b
  })
  return { banners: checked, log, problems }
}

// ---- Endfield: the wiki's tables ----

interface Cell {
  [field: string]: string
}
/** The rows of a section of a wiki page with banner tables. */
export function readCells(text: string, section: string): Cell[] {
  const part = new RegExp(`==\\s*${section}\\s*==([\\s\\S]*?)(?=\\n==[^=]|$)`).exec(text.replace(/<!--[\s\S]*?-->/g, ''))?.[1] ?? ''
  return [...part.matchAll(/\{\{Banners cell([\s\S]*?)\n\}\}/g)].map((m) =>
    Object.fromEntries([...m[1].matchAll(/^\|([\w ]+?)[ \t]*=[ \t]*(.*)$/gm)].map((x) => [x[1], x[2].trim()])),
  )
}

/**
 * A time on the clock of America's server, as if that were UTC. The tables use the Asian server's clock. Most banners change at the same
 * clock time on every server; the "synced" ones at the same moment, 13 hours earlier in America.
 */
function endfieldClock(cell: Cell, which: 'start' | 'end'): { ms: number; hour: boolean } | undefined {
  const own = cell[`ameu ${which}`]
  const m = /^(\d{4})\/(\d\d)\/(\d\d)(?: (\d\d):(\d\d))?/.exec(own || cell[which] || '')
  if (!m) return undefined
  const time = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0))
  return { ms: time - (!own && cell[`${which} synced`] === 'yes' ? 13 * 3_600_000 : 0), hour: !!m[4] }
}
/** The day in America. */
function endfieldDay(cell: Cell, which: 'start' | 'end'): string {
  const at = endfieldClock(cell, which)
  return at ? new Date(at.ms).toISOString().slice(0, 10) : ''
}
/** The moment: America's server is 5 hours behind UTC. */
function endfieldMoment(cell: Cell, which: 'start' | 'end'): string {
  const at = endfieldClock(cell, which)
  return at?.hour ? moment(at.ms + 5 * 3_600_000) : ''
}

const names = (list = '') => list.split(',').map(norm).filter(Boolean)
/** A weapon issue stays for this many Chartered banners, its own operator's included. */
const ISSUE_BANNERS = 3

/** A weapon issue in the wiki's `Issues` table. Its times are in UTC. */
export interface IssueRow {
  Name: string
  Type: string
  Image?: string
  WeaponsFeatured?: string
  Weapons6Star?: string
  AsiaStartTime: string
  AsiaEndTime?: string
  AmeuStartTime: string
  AmeuEndTime?: string
}
/** "2030-03-01 17:00:00" in UTC, as a moment. */
const utc = (time: string) => moment(Date.parse(`${time.replace(' ', 'T')}Z`))
const americaDay = (time: string) => new Date(Date.parse(time) - 5 * 3_600_000).toISOString().slice(0, 10)

/** Endfield's banners, from the text of the wiki's banner pages and its table of weapon issues. */
export function endfieldBanners(banners: string, issues: IssueRow[], today: string): Found[] {
  // When banners opened that open everywhere at once, with a version.
  const synced = new Set([...readCells(banners, 'Chartered'), ...readCells(banners, 'Special')].filter((c) => c['start synced'] === 'yes').map((c) => endfieldMoment(c, 'start')))
  const found: Found[] = []
  const add = (type: 'character' | 'rerun', cell: Cell, up: string[], end: string, note?: EndNote, closes = '') => {
    const start = endfieldDay(cell, 'start')
    if (!start || !up.length) return
    const banner: DataBanner = [type, start, end, up, [], norm(cell.name ?? '')]
    if (note) banner.push(note)
    const image = `${banner[5]} banner.png`
    found.push({ banner: withTimes(banner, endfieldMoment(cell, 'start'), closes), image, drops: up.map((name) => ({ name, kind: 'character', rarity: 6, rateUp: true })) })
  }
  // "Until the version update": a date of the wiki's until it has happened.
  const ending = (cell: Cell): [string, EndNote?, string?] => {
    const end = endfieldDay(cell, 'end')
    return !end ? ['', 'unknown'] : cell['end synced'] === 'yes' && end >= today ? [end, 'estimate'] : [end, undefined, endfieldMoment(cell, 'end')]
  }

  const chartered = readCells(banners, 'Chartered').sort((a, b) => endfieldDay(a, 'start').localeCompare(endfieldDay(b, 'start')))
  for (const c of chartered) add('character', c, names(c.rateup), ...ending(c))
  // Reruns have one operator. Others here let you pick one, which the app has no banner type for.
  // Their ends are certain, also when that's the version update (confirmed in game for Rossi's).
  for (const c of readCells(banners, 'Special')) {
    const end = endfieldDay(c, 'end')
    if (names(c.operators).length === 1) add('rerun', c, names(c.operators), end, end ? undefined : 'unknown', endfieldMoment(c, 'end'))
  }

  for (const i of issues) {
    const up = (i.WeaponsFeatured ?? '').split(';').map(norm).filter(Boolean)
    if (i.Type === 'Standard Issue' || !i.AmeuStartTime || !up.length) continue
    // The table has some of a version's first ones at America's own clock time; they open with the rest of the version.
    const asia = utc(i.AsiaStartTime)
    const opens = synced.has(asia) ? asia : utc(i.AmeuStartTime)
    const start = americaDay(opens)
    let [end, note, closes]: [string, EndNote?, string?] = ['', 'unknown']
    if (i.Type === 'Limited Issue') {
      // The game gives the end in words: "after 3 Chartered Headhunting banners". The wiki's date is a guess.
      const last = chartered.filter((c) => endfieldDay(c, 'start') >= addDays(start, -1))[ISSUE_BANNERS - 1]
      if (last) [end, note, closes] = ending(last)
    } else if (i.AmeuEndTime) {
      closes = utc(i.AmeuEndTime)
      ;[end, note] = [americaDay(closes), undefined]
      // It ends together with its operator's rerun. Where the hours differ, one is from after maintenance.
      const operator = found.find(({ banner: b }) => b[0] === 'rerun' && b[1] === start && b[2] === end && b[7]?.[1])?.banner
      if (operator) operator[7]![1] = closes = [operator[7]![1], closes].sort()[0]
    }
    const banner: DataBanner = ['weapon', start, end, up, [], norm(i.Name).replace(/ Issue$/, '')]
    if (note) banner.push(note)
    const all = [...new Set([...up, ...(i.Weapons6Star ?? '').split(';').map(norm).filter(Boolean)])]
    found.push({ banner: withTimes(banner, opens, closes ?? ''), image: norm(i.Image ?? ''), drops: all.map((name) => ({ name, kind: 'weapon', rarity: 6, rateUp: up.includes(name) })) })
  }
  return found
}

/** Endfield's reruns, operators and weapons, that would go on after the version they're in. They never do, so the wiki is wrong. */
export function pastVersion(found: Found[], issues: IssueRow[], versions: { StartTime: string; EndTime?: string }[], today: string): string[] {
  const weapons = new Set(issues.filter((i) => i.Type === 'RE-Factor Issue').flatMap((i) => (i.AmeuStartTime ? [`${norm(i.Name).replace(/ Issue$/, '')}|${norm(i.WeaponsFeatured ?? '')}`] : [])))
  return found.flatMap(({ banner: b }) => {
    if (b[2] < today || !(b[0] === 'rerun' || (b[0] === 'weapon' && weapons.has(`${b[5]}|${b[3].join(';')}`)))) return []
    const version = versions.filter((v) => v.StartTime && americaDay(utc(v.StartTime)) <= b[1]).sort((x, y) => y.StartTime.localeCompare(x.StartTime))[0]
    // By day: some of the wiki's hours are from after maintenance.
    const last = version?.EndTime && americaDay(utc(version.EndTime))
    return last && b[2] > last ? [`${describe(b)}: a rerun never goes on past its version, which ends ${last}. Is the wiki's date right?`] : []
  })
}

// ---- Putting them in the lists ----

const describe = (b: DataBanner) => `${b[5]} (${b[3].join(', ')}), ${b[1]} to ${b[2] || '?'}`
/** Kinds whose dates are known before their rate-ups, and that run one at a time (Arknights). They're listed without until then. */
const DATED_FIRST = new Set(['standard'])
/** Banners that ended this long ago aren't touched anymore. */
const SETTLED_DAYS = 30

/**
 * The app's list with what was found. Saved pulls belong to a banner by its type, first day and
 * rate-ups, so those never change by themselves once a banner has started; that's reported instead.
 */
export function mergeBanners(old: DataBanner[], found: DataBanner[], today: string): { banners: DataBanner[]; log: string[]; problems: string[] } {
  const log: string[] = []
  const problems: string[] = []
  const upcoming = (b: DataBanner) => b[1] > addDays(today, 1)
  const settled = (b: DataBanner) => !!b[2] && b[2] < addDays(today, -SETTLED_DAYS)
  const first = old.map((b) => b[1]).sort()[0] ?? ''
  const left = found.filter((f) => (f[3].length || DATED_FIRST.has(f[0])) && f[1] >= first)
  const take = (is: (f: DataBanner) => boolean): DataBanner | undefined => {
    const i = left.findIndex(is)
    return i < 0 ? undefined : left.splice(i, 1)[0]
  }
  // Exact matches first, so banners that share a name aren't mixed up.
  const exact = new Map(old.map((b) => [b, take((f) => f[0] === b[0] && f[1] === b[1] && sameList(f[3], b[3]))]))
  // Then those a day off: that's only which server's clock was used, so the app's day stays.
  for (const b of old) {
    if (exact.get(b)) continue
    const f = take((x) => x[0] === b[0] && Math.abs(Date.parse(x[1]) - Date.parse(b[1])) <= 86_400_000 && sameList(x[3], b[3]))
    if (f) exact.set(b, [f[0], b[1], ...f.slice(2)] as unknown as DataBanner)
  }
  const banners: DataBanner[] = []
  for (const b of old) {
    let f = exact.get(b)
    if (!f) {
      f = take((x) => x[0] === b[0] && Math.abs(Date.parse(x[1]) - Date.parse(b[1])) <= 7 * 86_400_000 && (sameList(x[3], b[3]) || (x[1] === b[1] && (x[5] === b[5] || !b[3].length || !x[3].length))))
      // With no rate-ups yet, there's nothing to match by but the day.
      if (f && !upcoming(b) && b[3].length && f[3].length) {
        if (!settled(b)) problems.push(`${describe(b)}: the source now says ${describe(f)}. Left as it was, because saved pulls are matched by the first day and rate-ups.`)
        f = undefined
      }
    }
    if (!f) {
      // Nobody can have pulled on it yet, so it can go: it was renamed or was never real.
      if (upcoming(b) && found.length) log.push(`Removed: ${describe(b)}`)
      else banners.push(b)
      continue
    }
    if (settled(b)) {
      banners.push(b)
      continue
    }
    // Missing isn't a correction: the page may be half done.
    const end = f[2] || b[2]
    const plain: DataBanner = [b[0], f[1], end, f[3].length ? f[3] : b[3], f[4].length ? f[4] : b[4], f[5] || b[5]]
    const note = f[2] ? f[6] : b[6] || (end ? undefined : 'unknown')
    if (note) plain.push(note)
    // A time goes with its day: an old one only stays while the day does.
    const time = (i: 0 | 1, sameDay: boolean): string => f[7]?.[i] || (sameDay && b[7]?.[i]) || ''
    const next = withTimes(plain, time(0, f[1] === b[1]), time(1, end === b[2]))
    // The order of names doesn't matter, so it's not a change.
    if (sameList(next[3], b[3])) next[3] = b[3]
    if (sameList(next[4], b[4])) next[4] = b[4]
    if (JSON.stringify(next) !== JSON.stringify(b)) log.push(`Changed: ${JSON.stringify(b)} to ${JSON.stringify(next)}`)
    banners.push(next)
  }
  for (const f of left) {
    log.push(`New: ${describe(f)}`)
    banners.push(f)
  }
  banners.sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]) || (a[5] < b[5] ? -1 : a[5] > b[5] ? 1 : 0))
  return { banners, log, problems }
}

/** Adds items that are new, to the lists they belong in. `pools`: the pages list everything a banner can give. */
export function mergeItems(data: PullData, found: Found[], top: number, pools: boolean): { data: PullData; log: string[]; problems: string[] } {
  const next = structuredClone(data)
  const log: string[] = []
  const problems = new Set<string>()
  const known = new Map(Object.entries(data.items).flatMap(([kind, byRarity]) => Object.entries(byRarity ?? {}).flatMap(([r, list]) => list.map((n): [string, string] => [n, `${kind} ${r}`]))))
  const pooled = new Set([...Object.values(data.midPool ?? {}).flat(), ...(data.midStandard ?? [])])
  for (const { banner, drops } of [...found].sort((a, b) => a.banner[1].localeCompare(b.banner[1]))) {
    for (const d of drops) {
      const is = `${d.kind} ${d.rarity}`
      if (!known.has(d.name)) {
        const list = ((next.items[d.kind] ??= {})[d.rarity] ??= [])
        next.items[d.kind]![d.rarity] = sorted([...list, d.name])
        known.set(d.name, is)
        log.push(`New item: ${d.name} (${is})`)
      } else if (known.get(d.name) !== is) {
        // The long lists of what else can drop have typos; a rate-up is worth a look.
        if (d.rateUp) problems.add(`${d.name} is ${is} on ${banner[5]}'s page, but ${known.get(d.name)} in the app. Left as it was.`)
        continue
      }
      if (!pools || d.rateUp) continue
      if (d.rarity === top) {
        // These pages are limited banners', so it says nothing about the standard banner.
        if (next.standard[d.kind]?.includes(d.name) || next.lossOnly?.[d.name]) continue
        next.lossOnly = { ...next.lossOnly, [d.name]: banner[1] }
        log.push(`A lost 50/50 can now give: ${d.name}, ${banner[1]}`)
      } else if (next.midPool && !pooled.has(d.name)) {
        next.midPool[banner[1]] = sorted([...(next.midPool[banner[1]] ?? []), d.name])
        pooled.add(d.name)
        log.push(`Can now come at random: ${d.name}, ${banner[1]}`)
      }
    }
  }
  if (next.midPool) next.midPool = Object.fromEntries(Object.entries(next.midPool).sort(([a], [b]) => a.localeCompare(b)))
  return { data: next, log, problems: [...problems] }
}

// ---- Banner art ----

/** A picture for scripts/art/banner-art.py to fetch: the first of these on the wiki. */
export interface ArtJob {
  game: string
  file: string
  wiki: string
  /** `part`: where the subject is; the card ends there, so that it's on the right (the text is on the left). */
  pictures: { title: string; part?: [number, number]; portrait?: true }[]
}

/** Where the subject is, in each game's pictures. Without a part, it's already on the right. */
const ART: Record<string, { wiki: string } & Partial<Record<'character' | 'weapon' | 'event' | 'kernel', [number, number]>>> = {
  genshin: { wiki: 'genshin-impact.fandom.com', character: [0.28, 0.8] },
  // Characters: a screenshot of the game's banner, without its menu. Only used when there's no splash art.
  hsr: { wiki: 'honkai-star-rail.fandom.com', character: [0.3, 0.98] },
  zzz: { wiki: 'zenless-zone-zero.fandom.com', character: [0, 0.7] },
  // The other kinds have someone on the right already.
  arknights: { wiki: 'arknights.wiki.gg', event: [0.28, 0.86], kernel: [0.1, 0.68] },
  endfield: { wiki: 'endfield.wiki.gg', character: [0, 0.5], weapon: [0, 0.62] },
}

/** Whether a banner is running or coming, so the picker shows its card. */
const showsCard = (b: DataBanner, today: string) => !b[2] || b[2] >= today
export const artKey = (b: DataBanner) => bannerArtKey({ type: b[0], startDate: b[1], name: TITLED.has(b[0]) && b[5] ? b[5] : b[3].join(' & '), featured: b[3] })

/** The pictures to get, for running and coming banners that don't have one yet (`have`: file names without .webp). */
export function artJobs(game: string, banners: DataBanner[], found: Found[], have: Set<string>, today: string): ArtJob[] {
  const { wiki, ...parts } = ART[game]
  return banners.flatMap((b) => {
    const file = artKey(b)
    const image = found.find((f) => f.banner[0] === b[0] && sameList(f.banner[3], b[3]) && Math.abs(Date.parse(f.banner[1]) - Date.parse(b[1])) <= 86_400_000)?.image
    if (!showsCard(b, today) || have.has(file) || !image) return []
    const type = b[0] as keyof typeof parts
    const part = game === 'arknights' ? parts[type] : parts[WEAPON_TYPES.has(type) ? 'weapon' : 'character']
    const pictures: ArtJob['pictures'] = [part ? { title: image, part } : { title: image }]
    if (game === 'hsr' && !WEAPON_TYPES.has(b[0])) pictures.unshift({ title: `Splash Screen ${b[5]}.png` })
    // A Light Cone banner's own picture is only there after the launch, the Light Cone's art before.
    if (game === 'hsr' && WEAPON_TYPES.has(b[0])) pictures.push({ title: `Light Cone ${b[3][0]} Artwork.png`, portrait: true })
    // The one with the date often comes after the launch. The announcement's is there before, with the character on the right.
    if (game === 'zzz' && b[0] === 'character') pictures.push({ title: `${b[5]}.png` })
    return [{ game, file, wiki, pictures }]
  })
}

/** Art of banners that are gone from the list: one that was coming was renamed or moved. */
export const orphanArt = (banners: DataBanner[], have: Iterable<string>) => {
  const known = new Set(banners.map(artKey))
  return [...have].filter((f) => /\d{4}-\d\d-\d\d/.test(f) && !known.has(f))
}

/** Banners that should have had a picture by now. */
export const missingArt = (banners: DataBanner[], have: Set<string>, today: string) =>
  banners.filter((b) => showsCard(b, today) && b[1] <= addDays(today, -ART_DAYS) && !have.has(artKey(b))).map((b) => `${describe(b)}: no picture on the wiki after ${ART_DAYS} days. Add one to scripts/art/banner-art.json as ${artKey(b)}.`)
const ART_DAYS = 4

// ---- Whose signature weapon it is ----

/** Featured top-rarity weapons nobody is known to own. */
export const ownerless = (data: PullData) => sorted(data.banners.filter((b) => WEAPON_TYPES.has(b[0])).flatMap((b) => b[3]).filter((n) => !data.owners?.[n]))

/**
 * The owner of a new weapon: named on its wiki page (HSR, ZZZ), else the only character on a banner
 * that started with it (give or take a day) who has no weapon yet. `types`: Genshin's weapon types, of weapons and characters.
 */
export function findOwner(data: PullData, weapon: string, page: string, types: Record<string, string> = {}): string | undefined {
  const characters = new Set(Object.values(data.items.character ?? {}).flat())
  const named = norm((/^\|[ \t]*characters[ \t]*=[ \t]*([^;\n]+)/m.exec(page) ?? /\[\[([^\]|]+)[^\]]*\]\](?:'s|') \[\[Exclusive W-Engine/.exec(page))?.[1] ?? '')
  if (characters.has(named)) return named
  const taken = new Set(Object.values(data.owners ?? {}))
  const starts = data.banners.filter((b) => WEAPON_TYPES.has(b[0]) && b[3].includes(weapon)).map((b) => b[1])
  const near = sorted(data.banners.filter((b) => !WEAPON_TYPES.has(b[0]) && Math.abs(Date.parse(b[1]) - Date.parse(starts[0])) <= 86_400_000).flatMap((b) => b[3])).filter((n) => !taken.has(n) && (!types[weapon] || !types[n] || types[n] === types[weapon]))
  return near.length === 1 ? near[0] : undefined
}
/** The weapon type on a Genshin character's or weapon's page. */
export const weaponType = (page: string) => (/^\|[ \t]*weapon[ \t]*=[ \t]*(\w+)/m.exec(page) ?? /^\|[ \t]*type[ \t]*=[ \t]*(\w+)/m.exec(page))?.[1]

// ---- Versions ----

/** The version in a patch notes title: "Version 7.3 "The World She Loves" Update Details" → "7.3". */
export const versionInTitle = (title: string) => /^Version ((?:Luna [IVX]+)|\d+\.\d+)\b/.exec(title)?.[1]

/** Adds a version to versions.ts, once it's out: the Patch field shouldn't offer it before. */
export function addVersion(file: string, game: string, version: string, start: string, today: string): { file: string; problem?: string } {
  const block = new RegExp(`(\\n {2}${game}: \\[\\r?\\n[\\s\\S]*?)(\\r?\\n {2}\\],)`)
  const list = block.exec(file)?.[1]
  if (!list) return { file, problem: `No ${game} list in versions.ts.` }
  const versions = [...list.matchAll(/\['([^']+)', '([\d-]+)'\]/g)]
  const known = versions.find((v) => v[1] === version)
  if (known) return known[2] === start ? { file } : { file, problem: `${game} ${version} starts ${start} according to the source, ${known[2]} in versions.ts.` }
  if (start > today) return { file }
  if (start <= (versions.at(-1)?.[2] ?? '')) return { file, problem: `${game} ${version} (${start}) isn't newer than the last version in versions.ts.` }
  const eol = file.includes('\r\n') ? '\r\n' : '\n'
  return { file: file.replace(block, (_, before: string, close: string) => `${before}${eol}    ['${version}', '${start}'],${close}`) }
}

// ---- The file ----

/** One banner or list per line, so changes are easy to read. */
export function format(d: PullData): string {
  const lines = (o: object, indent = '    ') => `{\n${Object.entries(o).map(([k, v]) => `${indent}${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n${indent.slice(2)}}`
  const items = Object.entries(d.items).map(([kind, byRarity]) => `    ${JSON.stringify(kind)}: ${lines(byRarity ?? {}, '      ')}`)
  const { banners, items: _, ...rest } = d
  return `{
  "banners": [
${banners.map((b) => `    ${JSON.stringify(b)}`).join(',\n')}
  ],
  "items": {
${items.join(',\n')}
  },
${Object.entries(rest).map(([k, v]) => `  ${JSON.stringify(k)}: ${Array.isArray(v) ? JSON.stringify(v) : lines(v as object)}`).join(',\n')}
}
`
}
