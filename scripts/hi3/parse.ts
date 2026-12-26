// Reading the pages the HI3 banner updater uses (see update.ts). Pure functions, tested on made-up pages.
import { itemArtKey } from '../../src/games/bannerartkey.ts'

/** A supply as Marisa's calendar shows it: which row, what it's called there, and its days. */
export interface CalendarEntry {
  row: string
  label: string
  start: string
  /** Last day (the day it changes over; the day before the next patch for one that runs to the end). */
  end: string
}

/** The equipment made for a battlesuit: its own at debut, or a later Divine Key set ("DLC"). */
export interface Gear {
  suit: string
  version: string
  weapon: string
  stigmata: string[]
  /** Where the names are from. Only 'wiki' is final: anything else is looked up again. */
  source: 'wiki' | 'hoyolab' | 'user'
}

export type Banner = [type: string, start: string, end: string, featured: string[], featuredMinor: string[], name: string]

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
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

/** The divs directly inside the one opening at `at`: class and inner HTML of each. */
function childDivs(html: string, at: number): { cls: string; inner: string }[] {
  const out: { cls: string; inner: string }[] = []
  const tag = /<div\b([^>]*)>|<\/div>/g
  tag.lastIndex = at
  let depth = 0
  let from = 0
  let cls = ''
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    if (m[0] !== '</div>') {
      depth++
      if (depth === 2) {
        cls = /class="([^"]*)"/.exec(m[1])?.[1] ?? ''
        from = tag.lastIndex
      }
    } else {
      if (depth === 2) out.push({ cls, inner: html.slice(from, m.index) })
      depth--
      if (depth === 0) break
    }
  }
  return out
}

/** Every version the calendar's version menu offers, e.g. "9.2". */
export function calendarVersions(html: string): string[] {
  return [...new Set([...html.matchAll(/<option value="(\d+\.\d+)"/g)].map((m) => m[1]))]
}

/**
 * Marisa's calendar page: a grid with one column per week and a row per kind of supply; how wide
 * an entry is tells how many weeks it runs. `near`: a date close to the patch, for the year.
 */
export function parseCalendar(html: string, near: string): { start: string; end: string; entries: CalendarEntry[] } {
  const weeks: { start: string; end: string }[] = []
  const entries: CalendarEntry[] = []
  for (const m of html.matchAll(/<div class="[^"]*\bgrid-cols-(\d+)[^"]*"[^>]*>/g)) {
    const cells = childDivs(html, m.index)
    const row = plainText(cells[0]?.inner ?? '')
    const isHeader = cells.slice(1).some((c) => /^WEEK 1\b/i.test(plainText(c.inner)))
    if (isHeader) {
      if (weeks.length) break // the events table: the supplies are done
      let month = ''
      let day = near
      for (const c of cells.slice(1)) {
        const text = plainText(c.inner).replace(/^WEEK \d+/i, '')
        const d = /([A-Za-z]{3,9})?\s*(\d{1,2})\s*-\s*([A-Za-z]{3,9})?\s*(\d{1,2})/.exec(text)
        if (!d) throw new Error(`Can't read the week "${plainText(c.inner)}"`)
        const start = nearestDate(d[1] ?? month, Number(d[2]), day)
        month = d[3] ?? d[1] ?? month
        const end = nearestDate(month, Number(d[4]), start)
        const length = daysBetween(start, end)
        if (length < 4 || length > 11 || (weeks.length && Math.abs(daysBetween(weeks.at(-1)!.end, start)) > 1)) {
          throw new Error(`The weeks don't follow each other at "${text.trim()}"`)
        }
        weeks.push({ start, end })
        day = end
      }
      continue
    }
    // Outfits aren't tracked, and only players coming back get the Returnee Supply.
    if (!weeks.length || !/SUPPLY|ASCENSION|CARNIVAL/i.test(row) || /OUTFIT|RETURNEE/i.test(row)) continue
    // Some rows have two columns per week, for supplies that start or end midweek.
    const perWeek = Math.max(1, Math.round(Number(m[1]) / (weeks.length + 1)))
    const dayAt = (at: number, edge: 'start' | 'end') => {
      const part = at % perWeek
      if (!part) return edge === 'start' ? weeks[at / perWeek].start : weeks[at / perWeek - 1].end
      const w = weeks[Math.floor(at / perWeek)]
      return addDays(w.start, Math.round((daysBetween(w.start, w.end) * part) / perWeek))
    }
    let col = 0
    for (const c of cells.slice(1)) {
      const span = Number(/\bcol-span-(\d+)/.exec(c.cls)?.[1] ?? 1)
      const label = plainText(c.inner)
      if (label) {
        if (col + span > weeks.length * perWeek) throw new Error(`"${label}" runs past the last week`)
        const last = col + span === weeks.length * perWeek
        entries.push({ row: row.toUpperCase(), label, start: dayAt(col, 'start'), end: addDays(dayAt(col + span, 'end'), last ? -1 : 0) })
      }
      col += span
    }
  }
  if (!weeks.length || !entries.length) throw new Error('No supply calendar found on the page')
  return { start: weeks[0].start, end: addDays(weeks.at(-1)!.end, -1), entries }
}

/** What the calendar calls things, where it isn't the start of the full name. */
const ALIASES: Record<string, string> = {
  vita: 'Lone Planetfarer',
  lp: 'Lone Planetfarer',
  jd: 'Jovial Deception: Shadowdimmer',
  lantern: 'Lone Destruction: Shadowchaser',
  thelema: 'Mad Pleasure: Shadowbringer',
  simp: "Schicksal's Imperative",
  ps: 'Peregrine Sword',
  hle: 'Hi♪ Love Elf♥',
  hofi: 'Herrscher of Finality',
  horb: 'Herrscher of Rebirth',
  hoh: 'Herrscher of Human: Ego',
  bfd: 'Behold! Fate-Defying Dragon',
  paws: 'Planar Armament: Warped Spacetime',
  coralie: 'Behold! Fate-Defying Dragon',
  sparkle: 'Thousand-Faced Maestro: Cameo!',
  teri: 'Theresa Apocalypse',
  theresa: 'Theresa Apocalypse',
  sera: 'Serapeum',
  sena: 'Senadina',
  youyun: 'Bailu Youyun',
}
export const plain = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')

/** The name in a label, without the notes after it ("Vita. Every 10 pulls give …"). */
const firstPart = (label: string) => label.split(/\n|\. /)[0]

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

/**
 * The equipment a label stands for: "X Equipment" is what came out with the battlesuit, "X DLC"
 * its newest Divine Key set by then. A label can also be the weapon's own name.
 */
export function findGear(label: string, gear: Gear[], version: string): Gear | undefined {
  const out = gear.filter((g) => newer(g.version, version) <= 0)
  const first = firstPart(label)
  const byWeapon = fullName(first, out.map((g) => g.weapon))
  if (byWeapon) return out.find((g) => g.weapon === byWeapon)
  const dlc = /\b(DLC|Divine Key)\b/i.test(first)
  const suit = fullName(first.replace(/\b(DLC|Divine Key|Equipment|Equip|Gear|Weapon)\b.*$/i, ''), [...new Set(out.map((g) => g.suit))])
  const sets = out.filter((g) => g.suit === suit).sort((a, b) => newer(a.version, b.version))
  return dlc ? sets.at(-1) : sets[0]
}

/** Several units taking turns: the page doesn't say which day is whose. */
const isRotation = (e: CalendarEntry) => /^CARNIVAL/.test(e.row) || />|rotation|alternating/i.test(e.label)

/** Calendar entries as the app's banners, plus what couldn't be worked out. */
export function toBanners(
  entries: CalendarEntry[],
  version: string,
  known: { battlesuits: string[]; astralops: string[]; gear: Gear[] },
): { banners: Banner[]; skipped: string[] } {
  const banners: Banner[] = []
  const skipped: string[] = []
  for (const e of entries) {
    const what = `${version} ${e.row}: "${e.label.replace(/\n/g, ' ')}" (${e.start} to ${e.end})`
    if (isRotation(e)) {
      skipped.push(`${what}: several units take turns, and the calendar doesn't say on which days.`)
      continue
    }
    const first = firstPart(e.label)
    if (/^BATTLESUIT|^ASCENSION/.test(e.row)) {
      const name = fullName(first, known.battlesuits)
      if (name) banners.push([e.row.startsWith('B') ? 'battlesuit' : 'ascension', e.start, e.end, [name], [], ''])
      else skipped.push(`${what}: unknown battlesuit.`)
    } else if (/^EQUIPMENT|^ARMAMENT/.test(e.row)) {
      const g = findGear(e.label, known.gear, version)
      if (g) banners.push([e.row.startsWith('E') ? 'equipment' : 'armament', e.start, e.end, [g.weapon], g.stigmata, ''])
      else skipped.push(`${what}: no weapon found for it.`)
    } else if (/^ASTRAL ?OP/.test(e.row)) {
      const name = fullName(first, known.astralops)
      if (name) banners.push(['astralop', e.start, e.end, [name], [], ''])
      else skipped.push(`${what}: unknown AstralOp.`)
    } else skipped.push(`${what}: a kind of supply the app doesn't know.`)
  }
  return { banners, skipped }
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
    changed.push(`${b[3][0]}: HoYo says it ends ${said.end}, the calendar ${b[2]}. Used HoYo's.`)
    return [b[0], b[1], said.end, b[3], b[4], b[5]]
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
