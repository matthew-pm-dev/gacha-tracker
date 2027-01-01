// Arknights' banners, from the game's own data (dates, kinds, who can be chosen) and the wiki (who is
// featured, names, pictures). Rules: docs/BANNERS.md. No fetching here, so everything can be tested.
import type { BannerTimes, DataBanner, PullData } from '../../src/games/pulldata/types.ts'
import { moment, norm, withTimes, type Found } from './parse.ts'

export interface Pool {
  gachaPoolId: string
  gachaPoolName: string
  gachaRuleType: string | number
  openTime: number
  endTime: number
  dynMeta?: {
    main6RarityCharId?: string
    sub6RarityCharId?: string
    rare5CharList?: string[]
    rarityPickCharDict?: Record<string, string[]>
    attainRare6CharList?: string[]
  } | null
  limitParam?: { freeCount?: number } | null
  linkageParam?: { guaranteeTarget6Count?: number; loopTarget6Count?: number } | null
}
export interface Operator {
  name: string
  rarity: string
  itemObtainApproach: string | null
  /** Only operators in the kernel pool have one. */
  classicPotentialItemId: string | null
}

/** The app's list starts here. */
const FIRST = '2026-01-01'
/** The game's kinds of banners → the app's (src/games/arknights.ts). */
const KINDS: Record<string, string> = {
  DOUBLE: 'standard', SINGLE: 'event', NORMAL: 'joint', SPECIAL: 'orient', LIMITED: 'limited', LINKAGE: 'crossover', ATTAIN: 'celebration',
  CLASSIC: 'kernel', CLASSIC_DOUBLE: 'kernel', FESCLASSIC: 'locating', CLASSIC_ATTAIN: 'kernel-celebration',
}
/** The wiki's kinds → the app's, and what it calls the ones that only have a number. */
const WIKI: Record<string, [type: string, numbered?: string]> = {
  standard: ['standard', 'Standard'], special: ['event'], rerun: ['event'], jo: ['joint', 'Joint Operation'], orient: ['orient', 'Orienteering'], front: ['front', 'The Front That Was'],
  celebration: ['limited'], festival: ['limited'], carnival: ['limited'], crossover: ['crossover'], 'crossover rerun': ['crossover'], linkup: ['celebration'],
  kernel: ['kernel', 'Kernel'], 'kernel locating': ['locating', 'Kernel Locating'], 'kernel linkup': ['kernel-celebration', 'Celebration - Kernel'],
}
/** The limited series on the wiki's list, and after how many newer banners an operator gets cheaper in the spark shop (4 years; Festival 5). */
const SERIES: Record<string, number> = { Celebration: 8, Carnival: 4, Festival: 5 }
/** Banners for returning players only, open for years. */
const IGNORED = 'RETURN_'

/** The server's day: its clock is 7 hours behind UTC. */
const day = (time: number) => new Date((time - 7 * 3600) * 1000).toISOString().slice(0, 10)
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000
/** For comparing names: the wiki leaves out some accents. */
const plain = (name: string) => name.replaceAll('ł', 'l').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '')
const stars = (o: Operator) => Number(o.rarity.replace('TIER_', ''))
const sorted = (names: string[]) => [...new Set(names)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
const list = (text = '') => text.split(',').map(norm).filter(Boolean)

interface WikiBanner {
  type: string
  title: string
  start: string
  end: string
  names: string[]
  /** For each name: 1 the new limited operator, 2 an older one. */
  limited: string[]
  image: string
}

/** The banners on the wiki's pages per year. */
export function wikiBanners(text: string): { banners: WikiBanner[]; unknown: string[] } {
  const unknown: string[] = []
  const banners = [...text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\{\{Banners cell([\s\S]*?)\}\}/g)].flatMap((m): WikiBanner[] => {
    const cell = Object.fromEntries([...m[1].matchAll(/^\|[ \t]*([\w ]+?)[ \t]*=[ \t]*(.*)$/gm)].map((x) => [x[1], x[2].trim()]))
    const date = (field: string) => /^(\d{4})\/(\d\d)\/(\d\d)/.exec(cell[`global${field}`] || cell[field] || '')?.slice(1).join('-') ?? ''
    const kind = WIKI[cell.type]
    if (!date('start') || date('start') < FIRST) return []
    if (!kind) {
      unknown.push(`${cell.name || cell.no}: the wiki has a new kind of banner, "${cell.type}".`)
      return []
    }
    const [type, numbered] = kind
    const title = numbered ? (cell.no ? `${numbered} ${cell.no}` : numbered) : norm(cell.name ?? '')
    const file = type === 'standard' ? `Standard Pool ${cell.no}` : cell.type.endsWith('rerun') ? `${title} Rerun` : title
    return [{ type, title, start: date('start'), end: date('end'), names: list(cell.operators).concat(list(cell.operators1), list(cell.operators2)), limited: list(cell.limited), image: `EN ${file} banner.png` }]
  })
  return { banners, unknown }
}

/**
 * The older limited operators in a limited banner's spark shop, by cost: every earlier one of its series. Celebration
 * leaves out the newest, which only returns the banner after. Null when the wiki's list doesn't have the operator.
 */
export function sparkShop(seriesText: string, main: string): Record<number, string[]> | null {
  for (const [series, cheaper] of Object.entries(SERIES)) {
    const section = seriesText.split(`===${series}===`)[1]?.split('===')[0] ?? ''
    const names = [...section.matchAll(/\|operator = (.+)/g)].map((m) => norm(m[1]))
    const at = names.findIndex((n) => plain(n) === plain(main))
    if (at < 0) continue
    const old = names.slice(0, series === 'Celebration' ? Math.max(0, at - 1) : at)
    return { 300: old.filter((_, i) => i > at - cheaper), 200: old.filter((_, i) => i <= at - cheaper) }
  }
  return null
}

/** Everything the app wants to know about Arknights' banners. */
export function arknightsBanners(pools: Pool[], characters: Record<string, Operator>, wikiText: string, standardPool: string[], seriesText: string, today: string) {
  const wiki = wikiBanners(wikiText)
  const problems = [...wiki.unknown]
  // Some names are shared with characters nobody can pull (a story version of an operator).
  const operators = Object.entries(characters).filter(([id, o]) => id.startsWith('char_') && o.itemObtainApproach?.includes('Headhunting') && stars(o) >= 3).map(([, o]) => o)
  const byName = new Map(operators.map((o) => [plain(o.name), o]))
  const named = (names: string[], about: string) =>
    names.flatMap((n) => {
      const o = byName.get(plain(n))
      if (!o) problems.push(`${about}: ${n} isn't an operator in the game's data.`)
      return o ? [o] : []
    })
  const also: Record<string, string[]> = {}
  const shops: NonNullable<PullData['shops']> = {}
  const found: Found[] = []
  const add = (type: string, title: string, start: string, end: string, up: Operator[], image?: string, times: BannerTimes = ['', '']) => {
    const names = (top: boolean) => sorted(up.filter((o) => (stars(o) === 6) === top).map((o) => o.name))
    const banner: DataBanner = [type, start, end, names(true), names(false), title]
    if (!end) banner.push('unknown')
    const timed = withTimes(banner, ...times)
    found.push(image ? { banner: timed, image, drops: [] } : { banner: timed, drops: [] })
    return timed
  }
  const fromWiki = (w: WikiBanner, start = w.start, end = w.end, ids: Operator[] = [], times?: BannerTimes) => {
    const old = w.names.filter((_, i) => w.limited[i] === '2')
    const up = ids.length ? ids : named(w.names.filter((n) => !old.includes(n)), w.title)
    const banner = add(w.type, w.title, start, end, up, w.image, times)
    // The limited one goes first: it's the one players come for, and the one given at 300.
    const main = byName.get(plain(w.names[w.limited.indexOf('1')] ?? ''))?.name
    if (main && banner[3].includes(main)) banner[3] = [main, ...banner[3].filter((n) => n !== main)]
    if (w.type === 'limited') {
      const shop = sparkShop(seriesText, main ?? '')
      if (shop) shops[`${w.type}|${start}`] = Object.fromEntries(Object.entries(shop).flatMap(([cost, names]) => (names.length ? [[cost, named(names, w.title).map((o) => o.name)]] : [])))
      else problems.push(`${w.title}: its limited operator isn't on the wiki's list of limited operators, so the older ones in its spark shop aren't known.`)
    }
    if (old.length) also[`${w.type}|${start}`] = named(old, w.title).map((o) => o.name)
  }

  const left = [...wiki.banners]
  for (const p of pools) {
    const [start, end] = [day(p.openTime), day(p.endTime)]
    if (start < FIRST || p.gachaPoolId.startsWith(IGNORED)) continue
    const times: BannerTimes = [moment(p.openTime * 1000), moment(p.endTime * 1000)]
    const known = KINDS[p.gachaRuleType]
    if (!known) {
      problems.push(`${p.gachaPoolName} (${start}): a new kind of banner in the game's data, ${p.gachaRuleType}.`)
      continue
    }
    if ((known === 'limited' && p.limitParam?.freeCount !== 300) || (known === 'crossover' && (p.linkageParam?.loopTarget6Count ?? p.linkageParam?.guaranteeTarget6Count) !== 120))
      problems.push(`${p.gachaPoolName} (${start}): its guarantee isn't the usual one. Check the rules in src/games/arknights.ts.`)
    const m = p.dynMeta
    const ids = m ? [m.main6RarityCharId, m.sub6RarityCharId, ...(m.rare5CharList ?? []), ...Object.values(m.rarityPickCharDict ?? {}).flat(), ...(m.attainRare6CharList ?? [])] : []
    const up = ids.flatMap((id) => (id && characters[id] ? [characters[id]] : []))
    // The Front That Was is an ordinary banner to the game.
    const i = left.findIndex((w) => (w.type === known || (known === 'joint' && w.type === 'front')) && days(w.start, start) <= 2)
    if (i >= 0) {
      const [w] = left.splice(i, 1)
      if (w.end && days(w.end, end) > 1 && end >= today) problems.push(`${w.title}: ends ${end} in the game's data, ${w.end} on the wiki. The app has the game's.`)
      fromWiki(w, start, end, up, times)
    } else add(known, /^(DOUBLE|CLASSIC|CLASSIC_DOUBLE|FESCLASSIC)$/.test(String(p.gachaRuleType)) ? '' : norm(p.gachaPoolName), start, end, up, undefined, times)
  }
  // The wiki can be ahead of the game's data, never the other way around for ones that are over.
  for (const w of left) if (!w.end || w.end >= today) fromWiki(w)

  const running = (types: string[]) => found.some(({ banner: b }) => types.includes(b[0]) && b[1] <= today && (!b[2] || b[2] >= today))
  if (!running(['standard']) || !running(['kernel', 'locating', 'kernel-celebration'])) problems.push('No standard or no kernel banner is running according to the sources, and there always is one. Have they stopped updating? See docs/REFERENCES.md.')

  const byStars = (n: number) => sorted(operators.filter((o) => stars(o) === n).map((o) => o.name))
  const byPool = {
    standard: standardPool.flatMap((n) => byName.get(plain(n)) ?? []),
    kernel: operators.filter((o) => o.classicPotentialItemId),
  }
  // Not the lower ones: the wiki's category has almost none of them, though they do drop.
  const poolNames = (rarity: number) => Object.fromEntries(Object.entries(byPool).map(([id, ops]) => [id, sorted(ops.filter((o) => stars(o) === rarity).map((o) => o.name))]))
  const extra: Partial<PullData> = {
    items: { character: { 3: byStars(3), 4: byStars(4), 5: byStars(5), 6: byStars(6) } },
    filler: { character: byStars(3) },
    midPools: poolNames(5),
    topPools: poolNames(6),
    also,
    shops,
  }
  return { found, extra, problems }
}
