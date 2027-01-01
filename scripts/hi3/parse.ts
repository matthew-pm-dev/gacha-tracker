// Reading the pages the HI3 banner updater uses (see update.ts). Pure functions, tested on made-up pages.
import { itemArtKey } from '../../src/games/bannerartkey.ts'
import type { BannerTimes, DataBanner } from '../../src/games/pulldata/types.ts'
import { moment, withTimes } from '../banners/parse.ts'

/** The equipment made for a battlesuit: its own at debut, or a later Divine Key set ("DLC"). */
export interface Gear {
  suit: string
  version: string
  weapon: string
  stigmata: string[]
  /** Where the names are from. Only 'wiki' is final: anything else is looked up again. */
  source: 'wiki' | 'hoyolab' | 'user'
}

export type Banner = DataBanner

/** The clock of America's server; the sources give each server's own clock, with the same hours. */
const serverTime = (date: string, hour: string) => moment(Date.parse(`${date}T${hour.padStart(2, '0')}:00:00-05:00`))
/** A banner on these days, with the times of the one it replaces where the day is the same. */
const onDays = (b: Banner, was: Banner | undefined, closes = ''): Banner =>
  withTimes([b[0], b[1], b[2], b[3], b[4], b[5]], (was?.[1] === b[1] && was[7]?.[0]) || '', closes || (was?.[2] === b[2] && was[7]?.[1]) || '')

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = (n: number) => String(n).padStart(2, '0')

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000

/** The date nearest to `near` with this month and day (the pages leave the year out). */
export function nearestDate(month: string, day: number, near: string): string {
  const m = MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1
  if (!m) throw new Error(`Unknown month "${month}"`)
  const year = Number(near.slice(0, 4))
  return [year - 1, year, year + 1]
    .map((y) => `${y}-${pad(m)}-${pad(day)}`)
    .sort((a, b) => Math.abs(daysBetween(near, a)) - Math.abs(daysBetween(near, b)))[0]
}

export function plainText(html: string): string {
  return html
    .replace(/<br[^>]*>|<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&[lr]squo;/g, '’')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

/** Short names the articles use for AstralOps, where they aren't the start of the full name. */
const ALIASES: Record<string, string> = {
  youyun: 'Bailu Youyun',
  theresa: 'Theresa Apocalypse',
}
export const plain = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')

/** The full name a short one stands for: exact, by nickname, or the only name starting with it. */
export function fullName(short: string, names: string[]): string | undefined {
  const s = plain(short)
  if (!s) return undefined
  const exact = names.find((n) => plain(n) === s)
  if (exact) return exact
  const alias = ALIASES[s]
  if (alias && names.includes(alias)) return alias
  const starts = names.filter((n) => plain(n).startsWith(s))
  return starts.length === 1 ? starts[0] : undefined
}

const newer = (a: string, b: string) => Number(a) - Number(b)

/** A battlesuit's equipment: what came out with it, or its newest Divine Key set by then. */
export function findGear(suit: string, divineKey: boolean, version: string, gear: Gear[]): Gear | undefined {
  const sets = gear.filter((g) => g.suit === suit && newer(g.version, version) <= 0).sort((a, b) => newer(a.version, b.version))
  return divineKey ? sets.at(-1) : sets[0]
}

// ---- The French articles: which supplies run when ----

/** What battlesuits and AstralOps are called in French (as the articles write it) and Chinese. Kept in names.json. */
export type Names = Record<string, { fr?: string[]; zh?: string[] }>

/** A HoYoLAB post's title in the languages that matter here. */
export interface Title {
  en: string
  fr: string
  zh: string
}

const FRENCH_MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre']
const WEEKDAYS = ['D', 'L', 'Ma', 'Me', 'J', 'V', 'S']
/** For comparing names in any alphabet: no accents, spaces or signs. */
export const bare = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

export interface Supply {
  type: string
  /** The line that names it, as written. */
  title: string
  start: string
  end: string
  /** When it opens and closes. A patch's first ones open after its maintenance, and the article doesn't say when that is. */
  times: BannerTimes
  /** A date whose weekday doesn't fit, so probably a typo. */
  doubt: string | undefined
}

/** "24 Décembre 2026" after one of these words, as a date. */
function frenchDate(text: string, after: RegExp): string | undefined {
  const at = text.search(after)
  const m = at < 0 ? null : /^[^\n]{0,60}?(\d{1,2})(?:er)? (\p{L}+) (20\d\d)/u.exec(text.slice(at))
  const month = m ? FRENCH_MONTHS.indexOf(m[2].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()) + 1 : 0
  return m && month ? `${m[3]}-${pad(month)}-${pad(Number(m[1]))}` : undefined
}

/**
 * One article of gamersfate.fr: a patch's dates and its supplies, in order. `known`: the patch's first
 * day, or for one that isn't out the days it can start between.
 */
export function parseArticle(html: string, known: string | { after: string; before: string }): { start: string; end: string; supplies: Supply[]; skipped: string[] } {
  const text = plainText(html.replace(/<h[2-4]\b[^>]*>/g, '\n# '))
  const said = [frenchDate(text, /débuter le/i), frenchDate(text, /est estimée au/i)]
  const start = typeof known === 'string' ? known : said.find((d) => d && d > known.after && d < known.before)
  if (!start) throw new Error("The article doesn't say when the patch starts")
  const supplies: Supply[] = []
  const skipped: string[] = []
  /** A day of the patch. An end at 4:00 is the maintenance: the day before is the last one. */
  const day = (weekday: string, d: string, m: string, hour: string) => {
    const from = addDays(start, -10)
    const year = Number(from.slice(0, 4))
    const date = [year, year + 1].map((y) => `${y}-${m}-${d}`).find((x) => x >= from)!
    const fits = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()].toLowerCase() === weekday.toLowerCase()
    return { date: Number(hour) < 6 ? addDays(date, -1) : date, fits, at: serverTime(date, hour) }
  }
  for (const section of text.split(/^# /m).slice(1)) {
    const [heading, ...lines] = section.split('\n')
    // Outfits and dorm supplies aren't tracked, and only players coming back get the "revenant" one.
    if (!/^Ravitaillement/i.test(heading) || /tenue|dortoir|revenant/i.test(heading)) continue
    const kind = /armure de combat/i.test(heading)
      ? 'battlesuit'
      : /ascension|avancé/i.test(heading)
        ? 'ascension'
        : /astral/i.test(heading)
          ? 'astralop'
          : /d.équipement\s*$/i.test(heading)
            ? 'equipment'
            : undefined
    if (!kind) {
      skipped.push(`"${heading.trim()}": a kind of supply the app doesn't know.`)
      continue
    }
    // Each supply: a line that names it, maybe notes, then its dates.
    let title = ''
    for (const line of lines) {
      const d = /^(?:De la mise à jour|D[uè]s? (\p{L}+) (\d\d)\/(\d\d) à (\d\d?)H).*? au (\p{L}+) (\d\d)\/(\d\d) à (\d\d?)H/iu.exec(line)
      if (!d) {
        if (/\d\d\/\d\d/.test(line)) skipped.push(`"${title || line}" (${line}): can't read the dates.`)
        else title ||= line
        continue
      }
      const from = d[1] ? day(d[1], d[2], d[3], d[4]) : { date: start, fits: true, at: '' }
      const to = day(d[5], d[6], d[7], d[8])
      const type = kind === 'ascension' && /^Arme\b/i.test(title) ? 'armament' : kind
      if (!title || to.date <= from.date) skipped.push(`"${title}" (${line}): the dates don't make sense.`)
      else supplies.push({ type, title, start: from.date, end: to.date, times: [from.at, to.at], doubt: from.fits && to.fits ? undefined : line })
      title = ''
    }
  }
  if (!supplies.length) throw new Error('No supplies found in the article')
  const last = supplies.map((s) => s.end).sort().at(-1)!
  const until = frenchDate(text, /prend(?:ra|re)[^\n.]{0,12} fin le|terminer le/i)
  return { start, end: until && addDays(until, -1) >= last ? addDays(until, -1) : last, supplies, skipped }
}

/** The battlesuit a French line names, from the names known or HoYo's own French titles (then it's added to `names`). */
export function frenchSuit(title: string, names: Names, titles: Title[], battlesuits: string[]): string | undefined {
  const known = Object.entries(names)
    .flatMap(([en, n]) => (n.fr ?? []).map((fr) => ({ en, fr: bare(fr) })))
    .filter((n) => bare(title).includes(n.fr))
    .sort((a, b) => b.fr.length - a.fr.length)[0]
  if (known) return known.en
  // "Coralie (MECA – Dragon rebelle)" or "Mei – MECA, Sentinelle de l'aube"
  const name = /\b(?:MECA|BIO|PSY|QUA|IMG|ASTR)\s*[,:–-]\s*([^()]+?)\s*\)?\s*$/u.exec(title)?.[1]
  if (!name) return undefined
  const post = titles.find((t) => bare(t.fr).includes(bare(name)) && battlesuits.some((b) => plain(t.en).includes(plain(b))))
  const en = post && longestIn(post.en, battlesuits)
  if (en) names[en] = { ...names[en], fr: [...(names[en]?.fr ?? []), name] }
  return en
}
const longestIn = (text: string, list: string[]) => list.filter((n) => plain(text).includes(plain(n))).sort((a, b) => b.length - a.length)[0]

/** Chinese names from HoYo's titles about new battlesuits and AstralOps: 全新S级角色「…」登场. */
export function learnChinese(titles: Title[], names: Names, battlesuits: string[], astralops: string[]) {
  for (const t of titles) {
    if (!/debut|coming soon/i.test(t.en) || /outfit|trailer|event/i.test(t.en)) continue
    const isOp = /AstralOp/i.test(t.en)
    const en = longestIn(t.en, isOp ? astralops : battlesuits)
    const zh = new RegExp(`${isOp ? '协同者' : '角色[^「]*'}${ZH_QUOTED}`).exec(t.zh)?.[1]
    if (en && zh && !names[en]?.zh?.some((z) => bare(z) === bare(zh))) names[en] = { ...names[en], zh: [...(names[en]?.zh ?? []), zh] }
  }
}

interface Known {
  names: Names
  titles: Title[]
  battlesuits: string[]
  astralops: string[]
  gear: Gear[]
}

/** An article's supplies as the app's banners, plus what couldn't be worked out. */
export function toBanners(supplies: Supply[], version: string, known: Known): { banners: Banner[]; skipped: string[] } {
  const banners: Banner[] = []
  const skipped: string[] = []
  const add = (s: Supply, up: string[], minor: string[] = []) => banners.push(withTimes([s.type, s.start, s.end, up, minor, ''], ...s.times))
  for (const s of supplies) {
    const what = `${version} ${s.type}: "${s.title}" (${s.start} to ${s.end})`
    if (s.type === 'astralop') {
      const name = fullName(s.title, known.astralops)
      if (name) add(s, [name])
      else skipped.push(`${what}: unknown AstralOp.`)
      continue
    }
    const suit = frenchSuit(s.title, known.names, known.titles, known.battlesuits)
    if (!suit) {
      skipped.push(`${what}: unknown battlesuit. It's added once HoYo's post about it is out, or its French name is in scripts/hi3/names.json.`)
    } else if (s.type === 'equipment' || s.type === 'armament') {
      const g = findGear(suit, /cl[ée] divine/i.test(s.title), version, known.gear)
      if (g) add(s, [g.weapon], g.stigmata)
      else skipped.push(`${what}: no weapon found for ${suit}.`)
    } else add(s, [suit])
  }
  return { banners, skipped }
}

// ---- HoYo's Chinese posts: exact dates, four weeks before ours ----

/** Chinese patches run this many days before the global ones. */
export const CHINA_AHEAD = 28
const ZH_QUOTED = '「((?:[^「」]|「[^「」]*」)+)」'

/** A supply from a Chinese post, with our dates. Without an end, the post has its dates only in a picture. */
export interface ChinaPost {
  type: string
  zh: string
  divineKey?: true
  /** A date, or the version it starts with. */
  start?: string
  end?: string
}

export function parseChinaPost(subject: string, text: string, posted: string): ChinaPost[] {
  // Outfits, and the anniversary's and New Year's supplies with several units taking turns.
  if (!/补给】/.test(subject) || /服装|庆典(?:角色|装备)/.test(subject)) return []
  const type = /跃升武装/.test(subject)
    ? 'armament'
    : /跃升补给/.test(subject)
      ? 'ascension'
      : /协同/.test(subject)
        ? 'astralop'
        : /装备补给|神之键/.test(subject)
          ? 'equipment'
          : /角色补给/.test(subject)
            ? 'battlesuit'
            : undefined
  if (!type) return []
  const date = '(?:(\\d{4})年)?(\\d{1,2})月(\\d{1,2})日\\s*(\\d{1,2})[:：]\\d\\d'
  const range = new RegExp(`(?:(\\d+\\.\\d+)版本更新后|${date})\\s*[~～-]\\s*${date}`)
  const dates = (line: string) => {
    const m = range.exec(line)
    if (!m) return {}
    const ours = (month: string, day: string, hour: string) => addDays(nearestDate(MONTHS[Number(month) - 1], Number(day), posted), CHINA_AHEAD - (Number(hour) < 6 ? 1 : 0))
    return { start: m[1] ?? ours(m[3], m[4], '12'), end: ours(m[7], m[8], m[9]) }
  }
  // Only the supply's own part: gift packs and side events further down have dates too.
  const own = text.split('补给规则')[0]
  if (/轮替/.test(subject)) {
    return own.split('\n').flatMap((l): ChinaPost[] => {
      const m = /^\s*([^：:]+)[：:]\s*(.+)$/.exec(l)
      const d = m ? dates(m[2]) : {}
      return m && d.end ? [{ type, zh: m[1].trim(), ...d }] : []
    })
  }
  const named = {
    battlesuit: `S级角色${ZH_QUOTED}`,
    ascension: `${ZH_QUOTED}跃升补给`,
    astralop: `S级协同者${ZH_QUOTED}`,
    equipment: `${ZH_QUOTED}的?推荐`,
    armament: `${ZH_QUOTED}的?推荐`,
  }[type]
  const zh = new RegExp(named).exec(own)?.[1]
  if (!zh) return []
  const open = /开放时间\s*([^>=]+)/.exec(own)?.[1] ?? ''
  return [{ type, zh, ...(type === 'equipment' && /神之键/.test(own) ? { divineKey: true as const } : {}), ...dates(open) }]
}

export interface Official {
  type: string
  name: string
  start: string
  end: string
  minor: string[]
}

/** The posts with dates as banners of one patch. */
export function officialBanners(posts: ChinaPost[], version: string, patch: { start: string; end: string }, known: Known): { banners: Official[]; unknown: string[] } {
  const banners: Official[] = []
  const unknown: string[] = []
  for (const p of posts) {
    if (!p.end || !p.start) continue
    const start = p.start === version ? patch.start : p.start
    if (!/^\d{4}-/.test(start) || start < patch.start || start > patch.end) continue
    const en = Object.entries(known.names).find(([, n]) => n.zh?.some((z) => bare(z) === bare(p.zh)))?.[0]
    const isGear = p.type === 'equipment' || p.type === 'armament'
    const g = en && isGear ? findGear(en, !!p.divineKey, version, known.gear) : undefined
    if (!en) unknown.push(p.zh)
    else if (!isGear || g) banners.push({ type: p.type, name: g?.weapon ?? en, start, end: p.end, minor: g?.stigmata ?? [] })
  }
  return { banners, unknown: [...new Set(unknown)] }
}

/** The article's banners with HoYo's dates where they differ, and the ones the article left out. */
export function applyOfficial(found: Banner[], official: Official[]): { banners: Banner[]; changed: string[]; confirmed: Banner[] } {
  const banners = [...found]
  const changed: string[] = []
  const confirmed: Banner[] = []
  const pairs = official.map((o) => {
    const same = found.filter((b) => b[0] === o.type && b[3][0] === o.name)
    return { o, b: same.sort((x, y) => Math.abs(daysBetween(x[1], o.start)) - Math.abs(daysBetween(y[1], o.start)))[0] as Banner | undefined }
  })
  const wrong = pairs.filter(({ o, b }) => b && (b[1] !== o.start || b[2] !== o.end))
  const compared = pairs.filter((p) => p.b).length
  // When most of them differ, it's the four weeks that are off, not the article.
  if (compared > 2 && wrong.length > compared / 2) {
    return { banners, changed: [`${wrong.length} of ${compared} dates differ from HoYo's Chinese posts moved by ${CHINA_AHEAD} days, so those weren't used. Is this patch closer to or further from the Chinese one than usual?`], confirmed }
  }
  for (const { o, b } of pairs) {
    const now = onDays([o.type, o.start, o.end, [o.name], b?.[4] ?? o.minor, ''], b)
    if (!b) {
      banners.push(now)
      changed.push(`${o.name} (${o.type}): not in the article, added from HoYo's Chinese post: ${o.start} to ${o.end}.`)
    } else if (wrong.some((w) => w.b === b)) {
      // The same one twice in a patch: each needs its own.
      if (banners.includes(b)) banners[banners.indexOf(b)] = now
      else banners.push(now)
      changed.push(`${o.name} (${o.type}): ${b[1]} to ${b[2]} in the article, ${o.start} to ${o.end} in HoYo's Chinese post. Used HoYo's.`)
    } else {
      confirmed.push(b)
      continue
    }
    confirmed.push(now)
  }
  return { banners, changed, confirmed }
}

/**
 * Puts a patch's new banners in place of the old ones. A banner that has started keeps its first
 * day, since saved pulls are matched by it, and stays when the sources no longer have it.
 */
export function replacePatch(old: Banner[], found: Banner[], today: string): { banners: Banner[]; notes: string[] } {
  const notes: string[] = []
  const left = [...old]
  const banners = found.map((b): Banner => {
    const i = left.findIndex((o) => o[0] === b[0] && o[3][0] === b[3][0] && Math.abs(daysBetween(o[1], b[1])) <= 6)
    if (i < 0) return b
    const [was] = left.splice(i, 1)
    if (was[1] === b[1] || was[1] > today) return b
    notes.push(`${b[3][0]} (${b[0]}): the sources now start it on ${b[1]}. Kept ${was[1]}, because it's already running.`)
    return onDays([b[0], was[1], b[2], b[3], b[4], b[5]], b)
  })
  for (const o of left) {
    // Not out yet and listed on other days now: it moved.
    if (o[1] > today && found.some((b) => b[0] === o[0] && b[3][0] === o[3][0])) continue
    banners.push(o)
    notes.push(`${o[3][0]} (${o[0]}, ${o[1]} to ${o[2]}): in the list, but the sources don't have it (any more). Kept.`)
  }
  return { banners, notes }
}

// ---- The wiki: which battlesuit a weapon or stigmata set was made for ----

const field = (text: string, name: string) =>
  (new RegExp(`^\\|\\s*${name}[ \\t]*=[ \\t]*(.*)$`, 'm').exec(text)?.[1] ?? '').replace(/<!--.*?-->/g, '').trim()

/** Reads a wiki weapon or stigmata page. Null for any other page, and for ones not given by a supply. */
export function parseItem(title: string, text: string): { kind: 'weapon' | 'stigmata'; version: string; names: string[]; suit: string | undefined } | null {
  const kind = /^\s*\{\{(Weapon|Stigmata) Entry/.exec(text)?.[1]
  if (!kind || field(text, 'rarity') !== '4' || field(text, 'obtainSupply') !== 'yes') return null
  const suit = /\[\[([^\]|]+)(?:\|[^\]]+)?\]\]\s*equip|equipped (?:by|on|with) \[\[([^\]|]+)/i.exec(text)
  const names = kind === 'Weapon' ? [field(text, 'name') || title] : ['T', 'M', 'B'].map((s) => field(text, `slot${s}`)).filter(Boolean)
  return { kind: kind === 'Weapon' ? 'weapon' : 'stigmata', version: field(text, 'version'), names, suit: suit?.[1] ?? suit?.[2] }
}

/** Weapon and stigmata pages as sets, for the battlesuits that have both. */
export function gearFromItems(items: NonNullable<ReturnType<typeof parseItem>>[]): Gear[] {
  return items
    .filter((i) => i.kind === 'weapon' && i.suit)
    .flatMap((w) => {
      const s = items.find((i) => i.kind === 'stigmata' && i.suit === w.suit && i.version === w.version)
      return s ? [{ suit: w.suit!, version: w.version, weapon: w.names[0], stigmata: s.names, source: 'wiki' as const }] : []
    })
}

/** Adds newly found sets. A wiki one replaces the same battlesuit's stand-in for that version. */
export function mergeGear(old: Gear[], found: Gear[]): Gear[] {
  const out = [...old]
  for (const g of found) {
    const i = out.findIndex((o) => o.suit === g.suit && o.version === g.version)
    if (i < 0) out.push(g)
    else if (out[i].source !== 'wiki' && g.source === 'wiki') out[i] = g
  }
  return out.sort((a, b) => newer(a.version, b.version) || a.suit.localeCompare(b.suit))
}

// ---- HoYo's own posts ----

const quoted = `["“”]([^"“”]+)["“”]`

/** Until the wiki has it: a new Divine Key and its stigmata set (not the pieces' names), from HoYo's post about it. */
export function gearFromPost(text: string, battlesuits: string[]): Gear | undefined {
  const line = text.split('\n').find((l) => /After the v[\d.]+ update/.test(l) && /Divine Key/.test(l) && /Equipment Supply/.test(l))
  if (!line) return undefined
  const weapon = new RegExp(`Divine Key ${quoted}`).exec(line)?.[1]
  const set = new RegExp(`${quoted} stigma set`, 'i').exec(line)?.[1] ?? new RegExp(`stigma set ${quoted}`, 'i').exec(line)?.[1]
  const version = /After the v([\d.]+) update/.exec(line)?.[1]
  // The battlesuit it's for is the one the skill texts name.
  const suit = battlesuits
    .map((n) => ({ n, count: text.split(`equipped by ${n}`).length - 1 }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count || b.n.length - a.n.length)[0]?.n
  if (!weapon || !set || !version || !suit) return undefined
  return { suit, version, weapon, stigmata: ['T', 'M', 'B'].map((s) => `${set} (${s})`), source: 'hoyolab' }
}

/** Last days given in HoYo's posts: "After the v9.2 update and until 12:00, FEB 5, … Vita within 60 AstralOp Supply drops". */
export function officialEnds(text: string, version: string, start: string): { line: string; end: string }[] {
  return text.split('\n').flatMap((line) => {
    if (!line.includes(`v${version} update`) || !/supply/i.test(line) || /outfit supply/i.test(line)) return []
    const d = /12:00,? ([A-Z]{3})[a-z]* (\d{1,2})/i.exec(line)
    return d ? [{ line, end: nearestDate(d[1], Number(d[2]), start) }] : []
  })
}

/** Banners from the first day of the patch, with the end HoYo gives where it does; what differed. */
export function applyOfficialEnds(banners: Banner[], ends: { line: string; end: string }[], start: string): { banners: Banner[]; changed: string[] } {
  const changed: string[] = []
  const what: Record<string, RegExp> = { battlesuit: /Battlesuit Supply/i, equipment: /Equipment Supply/i, astralop: /AstralOp Supply/i }
  const out = banners.map((b): Banner => {
    if (b[1] !== start || !what[b[0]]) return b
    const said = ends.find((e) => what[b[0]].test(e.line) && plain(e.line).includes(plain(b[3][0])))
    if (!said || said.end === b[2]) return b
    changed.push(`${b[3][0]}: HoYo's global post says it ends ${said.end}, the list said ${b[2]}. Used HoYo's.`)
    return onDays([b[0], b[1], said.end, b[3], b[4], b[5]], b, serverTime(said.end, '12'))
  })
  return { banners: out, changed }
}

// ---- Banner art ----

/** One of HoYo's posts on HoYoLAB, with its pictures in order. */
export interface Post {
  subject: string
  date: string
  images: { url: string; width: number; height: number }[]
}

/** A picture for scripts/art/banner-art.py to fetch: the first of these that's there. */
export interface ArtJob {
  game: 'hi3'
  file: string
  wiki: string
  pictures: { url?: string; title?: string; part?: number[]; figure?: true; box?: 'panel' | number[]; stigmata?: string[] }[]
}

/** Every item the banners feature, with what it is. The same ones keep coming back, so each has one picture. */
export function artItems(banners: Banner[]): { name: string; kind: 'battlesuit' | 'weapon' | 'astralop' }[] {
  const kinds = { battlesuit: 'battlesuit', ascension: 'battlesuit', equipment: 'weapon', armament: 'weapon', astralop: 'astralop' } as const
  return [...new Map(banners.flatMap((b) => b[3].map((name) => [name, { name, kind: kinds[b[0] as keyof typeof kinds] }] as const))).values()]
}

/** The post that introduced a battlesuit or AstralOp. Later ones show its outfits or reruns. */
export function debutPost(name: string, kind: 'battlesuit' | 'astralop', posts: Post[]): Post | undefined {
  return posts
    .filter((p) => {
      const s = plain(p.subject)
      return s.includes(plain(name)) && s.includes(kind) && /debut|coming ?soon/.test(s) && !s.includes('outfit')
    })
    .sort((a, b) => a.date.localeCompare(b.date))[0]
}

/** Where an item's picture can be, best first. `post`: its debut post, for a weapon its battlesuit's. `stigmata`: a weapon's. */
export function artJob({ name, kind }: ReturnType<typeof artItems>[number], post?: Post, stigmata: string[] = []): ArtJob {
  // The wiki leaves colons out of file names.
  const file = name.replaceAll(':', '')
  const wide = (i: Post['images'][number] | undefined) => (i && i.width / i.height > 1.7 ? i.url : undefined)
  // Always the same order: a title picture, the character alone, screenshots, the weapon with its stigmata.
  const second = wide(post?.images[1])
  const last = post && post.images.length > 2 ? wide(post.images.at(-1)) : undefined
  const alone: ArtJob['pictures'] = second ? [{ url: second, part: [0, 0.75] }] : []
  const pictures: ArtJob['pictures'] =
    kind === 'weapon'
      ? [...(last ? [{ url: last, box: 'panel' as const }] : []), { title: `${file} (5) (Icon).png`, box: [0, 0, 1, 1], stigmata: stigmata.map((s) => s.replaceAll(':', '')) }]
      : kind === 'battlesuit'
        ? [...alone, { title: `${file}.png`, figure: true }]
        : [{ title: `${file} (AstralOp).png`, figure: true }, { title: `${file}.png`, figure: true }, ...alone]
  return { game: 'hi3', file: itemArtKey(name), wiki: 'honkaiimpact3.fandom.com', pictures }
}
