import type { PullConfig, PullKind } from '../games/types'
import type { DataBanner, PullData } from '../games/pulldata'
import type { Banner, Pull } from '../db/types'
import { addDays } from '../lib/dates'
import { bannerType, pityGroup, runEnd, sortRuns, startFor, type PityState } from './pulls'

// Live logging: picking the banner to pull on, the pull counter, quick picks for the slots,
// and filler for unlogged pulls (made up on display, never saved).

/** A banner the user can pull on: one from the built-in list, or a standard banner. */
export interface BannerChoice {
  type: string
  name: string
  startDate: string
  endDate: string
  featured: string[]
  featuredMinor: string[]
  /** Banner name as the game calls it ("Ballad in Goblets"), for display. */
  title: string
}

/** Run name for a banner: its featured units ("Furina", "Splendor of Tranquil Waters & Absolution"), or the type name for standard. */
export function runName(cfg: PullConfig, b: Pick<BannerChoice, 'type' | 'featured'>): string {
  return b.featured.length ? b.featured.join(' & ') : (bannerType(cfg, b.type)?.name ?? b.type)
}

export function choiceFromData(cfg: PullConfig, [type, start, end, featured, featuredMinor, title]: DataBanner): BannerChoice {
  return { type, name: runName(cfg, { type, featured }), startDate: start, endDate: end, featured, featuredMinor, title }
}

/**
 * Every built-in banner with an end date: a banner listed without one runs until the day before
 * the next banner of its type starts (the newest one has no end yet).
 */
export function withEnds(cfg: PullConfig, data: PullData): BannerChoice[] {
  const list = data.banners.map((b) => choiceFromData(cfg, b))
  return list.map((b) => {
    if (b.endDate) return b
    const next = list.filter((o) => o.type === b.type && o.startDate > b.startDate).map((o) => o.startDate).sort()[0]
    return next ? { ...b, endDate: addDays(next, -1) } : b
  })
}

/** Banners running on `today` (newest first), then the banner types without featured units (standard). */
export function bannersNow(cfg: PullConfig, data: PullData, today: string): BannerChoice[] {
  const live = withEnds(cfg, data)
    .filter((b) => b.startDate <= today && (!b.endDate || today <= b.endDate))
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
  return [...live, ...standardChoices(cfg)]
}

/** Banner types with no featured units: one ongoing run each, from the start of time. */
export function standardChoices(cfg: PullConfig): BannerChoice[] {
  return cfg.bannerTypes
    .filter((t) => t.rateUp == null)
    .map((t) => ({ type: t.id, name: t.name, startDate: '2000-01-01', endDate: '', featured: [], featuredMinor: [], title: t.name }))
}

/** Every built-in banner, newest first (for logging an older one). */
export function allBanners(cfg: PullConfig, data: PullData): BannerChoice[] {
  return withEnds(cfg, data).sort((a, b) => b.startDate.localeCompare(a.startDate) || a.type.localeCompare(b.type))
}

/** The run already logged for this banner, if any (same type and featured units, starting the same day; standard: same type). */
export function findRun(cfg: PullConfig, runs: Banner[], b: BannerChoice): Banner | undefined {
  const standard = bannerType(cfg, b.type)?.rateUp == null
  return runs.find((r) => r.type === b.type && (standard || (r.startDate === b.startDate && r.name.toLowerCase() === b.name.toLowerCase())))
}

/** A new run for this banner, starting where the history leaves its pity group. */
export function newRun(
  cfg: PullConfig,
  b: BannerChoice,
  runs: Banner[],
  pulls: Pull[],
): Omit<Banner, 'id' | 'gameId' | 'createdAt' | 'updatedAt'> {
  // Only runs before this banner count (when logging an older banner after newer ones).
  const before = runs.filter((r) => r.startDate <= b.startDate)
  const start = startFor(cfg, b.type, before, pulls)
  return {
    type: b.type,
    name: b.name,
    startDate: b.startDate,
    featured: b.featured,
    featuredMinor: b.featuredMinor,
    startPity: start.pity,
    startGuaranteed: start.guaranteed,
    pulls: 0,
  }
}

const sameNames = (a: string[], b: string[]) => {
  const names = new Set(a.map((n) => n.toLowerCase()))
  return names.size === new Set(b.map((n) => n.toLowerCase())).size && b.every((n) => names.has(n.toLowerCase()))
}

/**
 * The built-in banner a run was pulled on: same type and first day, and the same featured units.
 * If none matches exactly, one that features all of the run's units and more (an older built-in
 * list was missing some).
 */
export function builtInBanner(list: BannerChoice[], run: Banner): BannerChoice | undefined {
  if (!run.featured.length) return undefined
  const sameDay = list.filter((b) => b.type === run.type && b.startDate === run.startDate)
  return (
    sameDay.find((b) => sameNames(b.featured, run.featured)) ??
    sameDay.find((b) => run.featured.every((n) => b.featured.some((x) => x.toLowerCase() === n.toLowerCase())))
  )
}

/**
 * Saved runs whose featured units differ from the (since corrected) built-in list, corrected.
 * A pull that was tagged a loss can turn into a win, so a later run that started where the
 * wrong one ended moves along; one the user set differently is left alone.
 */
export function correctedRuns(cfg: PullConfig, data: PullData, runs: Banner[], pulls: Pull[]): Banner[] {
  const list = withEnds(cfg, data)
  const fixed = new Map<string, Banner>()
  for (const run of runs) {
    const b = builtInBanner(list, run)
    if (!b) continue
    const featuredOk = sameNames(b.featured, run.featured)
    // An empty built-in list just means the lower-rarity ones aren't known, unless the list was wrong.
    const minorOk = sameNames(b.featuredMinor, run.featuredMinor) || (featuredOk && !b.featuredMinor.length)
    if (featuredOk && minorOk) continue
    fixed.set(run.id, {
      ...run,
      name: !featuredOk && run.name === runName(cfg, run) ? b.name : run.name,
      featured: featuredOk ? run.featured : b.featured,
      featuredMinor: minorOk ? run.featuredMinor : b.featuredMinor,
    })
  }
  const last = new Map<string, Banner>() // pity group → the run before, as saved
  for (const run of sortRuns(runs)) {
    const group = pityGroup(cfg, run.type)
    const prev = last.get(group)
    last.set(group, run)
    const prevFixed = prev && fixed.get(prev.id)
    if (!prev || !prevFixed) continue
    const was = runEnd(cfg, prev, pulls).guaranteed
    const now = runEnd(cfg, prevFixed, pulls).guaranteed
    if (was !== now && run.startGuaranteed === was) fixed.set(run.id, { ...(fixed.get(run.id) ?? run), startGuaranteed: now })
  }
  return [...fixed.values()]
}

/**
 * The date to save with a pull logged today. A banner that's over wasn't pulled on today: such a
 * pull gets the date of the last dated pull before it on the banner, or none (it then counts
 * from the banner's first day).
 */
export function pullDate(cfg: PullConfig, data: PullData | null, run: Banner, pulls: Pull[], n: number, today: string): string | undefined {
  const end = data ? builtInBanner(withEnds(cfg, data), run)?.endDate : undefined
  if (!end || today <= end) return today
  return pulls
    .filter((p) => p.bannerId === run.id && p.date && p.n <= n)
    .map((p) => p.date!)
    .sort()
    .at(-1)
}

/** Where the run stands now: pity (pulls since the last top-rarity pull) and whether the next one is guaranteed. */
export function runNow(cfg: PullConfig, run: Banner, pulls: Pull[]): PityState {
  return runEnd(cfg, run, pulls)
}

/**
 * The user types the pity they see in game. Before any top-rarity pull in the run that moves
 * the pity carried in; after one, it moves the pull count (pity counts from that pull).
 */
export function setPity(cfg: PullConfig, run: Banner, pulls: Pull[], pity: number): Pick<Banner, 'startPity' | 'pulls'> {
  const top = cfg.rarities[0]
  const tops = pulls.filter((p) => p.bannerId === run.id && p.rarity === top && !p.free).map((p) => p.n)
  const p = Math.max(0, Math.round(pity))
  if (tops.length === 0) {
    const startPity = p - run.pulls
    return startPity >= 0 ? { startPity, pulls: run.pulls } : { startPity: 0, pulls: p }
  }
  return { startPity: run.startPity, pulls: Math.max(...tops) + p }
}

/** Pull numbers opened by a +N: the next N after the run's count. */
export function openSlots(run: Pick<Banner, 'pulls'>, count: number): number[] {
  return Array.from({ length: count }, (_, i) => run.pulls + i + 1)
}

// ---- Items ----

export interface ItemInfo {
  name: string
  rarity: number
  kind: PullKind
}

/** Every item the game data knows, by lower-case name. */
export function itemIndex(data: PullData): Map<string, ItemInfo> {
  const out = new Map<string, ItemInfo>()
  for (const [kind, byRarity] of Object.entries(data.items) as [PullKind, Record<number, string[]>][]) {
    for (const [rarity, names] of Object.entries(byRarity)) {
      for (const name of names) out.set(name.toLowerCase(), { name, rarity: Number(rarity), kind })
    }
  }
  return out
}

/**
 * Quick picks for a slot, most likely first: the featured top-rarity units, the featured
 * lower-rarity ones, the lower-rarity things the user pulled lately on this game (and past
 * limiteds where a loss can go to them), then the standard top-rarity pool.
 * Names not in the game data (and logged before) keep their logged rarity and kind.
 */
export function quickPicks(cfg: PullConfig, data: PullData, run: Banner, history: Pull[], limit = 24): ItemInfo[] {
  const index = itemIndex(data)
  const kind = bannerType(cfg, run.type)?.kind ?? 'character'
  const out = new Map<string, ItemInfo>()
  const add = (info: ItemInfo | undefined) => {
    if (info && !out.has(info.name.toLowerCase())) out.set(info.name.toLowerCase(), info)
  }
  const top = cfg.rarities[0]
  const mid = cfg.rarities[1]
  for (const n of run.featured) add(index.get(n.toLowerCase()) ?? { name: n, rarity: top, kind })
  for (const n of run.featuredMinor) add(index.get(n.toLowerCase()) ?? { name: n, rarity: mid ?? top, kind })
  // Recent lower-rarity pulls; top-rarity ones only where a loss can go to a past limited (Endfield).
  const pastLimited = bannerType(cfg, run.type)?.lossToLimited
  const recent = [...history]
    .filter((p) => p.rarity === mid || (pastLimited && p.rarity === top && p.kind === kind))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  for (const p of recent) {
    if (out.size >= limit) break
    add(index.get(p.name.toLowerCase()) ?? { name: p.name, rarity: p.rarity, kind: p.kind })
  }
  for (const n of data.standard[kind] ?? []) add(index.get(n.toLowerCase()) ?? { name: n, rarity: top, kind })
  return [...out.values()]
}

/** Items whose name contains the text, best matches (name starts with it) first. */
export function searchItems(data: PullData, text: string, limit = 12): ItemInfo[] {
  const q = text.trim().toLowerCase()
  if (!q) return []
  const all = [...itemIndex(data).values()].filter((i) => i.name.toLowerCase().includes(q))
  all.sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)) || b.rarity - a.rarity || a.name.localeCompare(b.name))
  return all.slice(0, limit)
}

// ---- Filler ----

/** A small, steady hash: the same run and pull number always get the same filler item. */
function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  // Mix the bits so nearby keys don't give nearby numbers.
  h ^= h >>> 16
  h = Math.imul(h, 2246822507)
  h ^= h >>> 13
  h = Math.imul(h, 3266489909)
  h ^= h >>> 16
  return h >>> 0
}

/** A steady number from 0 up to (not including) 1. */
const chance = (key: string) => hash(key) / 4294967296

/** Fewest maxed second-rarity units, per banner, for the made-up ones to look random. */
export const MIN_FILLER_POOL = 6

/** What the filler may use for a banner's second-rarity pulls: featured and off-rate units known to be maxed. */
export function fillerPools(cfg: PullConfig, data: PullData, run: Banner, maxed: Set<string>): { featured: ItemInfo[]; offRate: ItemInfo[]; unconfirmed: ItemInfo[]; candidates: ItemInfo[] } {
  const type = bannerType(cfg, run.type)
  const mid = cfg.rarities[1]
  const kinds = type?.rates?.midKinds ?? (Object.keys(cfg.kinds) as PullKind[])
  const index = itemIndex(data)
  const featuredNames = new Set(run.featuredMinor.map((n) => n.toLowerCase()))
  const featuredAll = run.featuredMinor.map((n) => index.get(n.toLowerCase()) ?? { name: n, rarity: mid, kind: type?.kind ?? 'character' })
  const pool = [...index.values()].filter((i) => i.rarity === mid && kinds.includes(i.kind) && !featuredNames.has(i.name.toLowerCase()))
  return {
    featured: featuredAll.filter((i) => maxed.has(i.name.toLowerCase())),
    unconfirmed: featuredAll.filter((i) => !maxed.has(i.name.toLowerCase())),
    offRate: pool.filter((i) => maxed.has(i.name.toLowerCase())),
    candidates: pool.filter((i) => !maxed.has(i.name.toLowerCase())),
  }
}

/**
 * Made-up pulls for the counted pulls the user didn't log, so a run reads as complete (e.g. full
 * 10-pulls for a results card). Not saved, and they never count for pity or dupes; ids start
 * with "filler:". They follow the banner's rules: a second-rarity pull at its base chance and
 * always within its "every 10" (a logged one or better resets that count), featured ones at the
 * rate-up chance. Only units in `maxed` are used for those (an unlogged 4★ is most likely a dupe
 * the user didn't bother logging); the rest are the lowest rarity. Top-rarity pulls are never
 * made up. The same run and pull number always give the same result.
 */
export function fillerPulls(cfg: PullConfig, data: PullData, run: Banner, logged: Pull[], maxed: Set<string> = new Set()): Pull[] {
  const type = bannerType(cfg, run.type)
  const kind = type?.kind ?? 'character'
  const lowList = data.filler[kind]?.length ? data.filler[kind]! : (Object.values(data.filler).find((l) => l?.length) ?? [])
  const lowKind = data.filler[kind]?.length ? kind : ((Object.keys(data.filler) as PullKind[]).find((k) => data.filler[k]?.length) ?? kind)
  const low = cfg.rarities[cfg.rarities.length - 1]
  const mid = cfg.rarities[1]
  const rates = type?.rates
  const pools = rates && mid != null ? fillerPools(cfg, data, run, maxed) : null
  const byN = new Map(logged.filter((p) => p.bannerId === run.id && !p.free).map((p) => [p.n, p]))
  const make = (n: number, name: string, rarity: number, k: PullKind): Pull => ({
    id: `filler:${run.id}:${n}`,
    gameId: run.gameId,
    bannerId: run.id,
    n,
    name,
    rarity,
    kind: k,
    createdAt: run.createdAt,
  })
  const out: Pull[] = []
  let since = 0 // pulls since the last second-rarity-or-better one
  for (let n = 1; n <= run.pulls; n++) {
    const p = byN.get(n)
    since++
    if (p) {
      if (mid != null && p.rarity >= mid) since = 0
      continue
    }
    if (rates && pools && chance(`${run.id}|${n}|mid`) < (since >= rates.midEvery ? 1 : rates.mid)) {
      const up = pools.featured.length > 0 && chance(`${run.id}|${n}|up`) < (rates.midRateUp ?? 0)
      const list = up ? pools.featured : pools.offRate.length ? pools.offRate : pools.featured
      if (list.length) {
        const item = list[hash(`${run.id}|${n}|pick`) % list.length]
        out.push(make(n, item.name, item.rarity, item.kind))
        since = 0
        continue
      }
    }
    if (lowList.length) out.push(make(n, lowList[hash(`${run.id}|${n}`) % lowList.length], low, lowKind))
  }
  return out
}

/** What the filler wants confirmed for a set of banners: unconfirmed featured units, and more maxed units where too few are known. */
export interface FillerNeeds {
  /** Featured second-rarity units on banners with unlogged pulls, not known to be maxed. */
  featured: ItemInfo[]
  /** Fewest maxed off-rate units any of those banners has (when below MIN_FILLER_POOL). */
  have: number | null
  /** Units that could be confirmed to make up the shortfall. */
  candidates: ItemInfo[]
  /** How many things to ask about (featured units, plus one for a shortfall). */
  count: number
}

export function fillerNeeds(cfg: PullConfig, data: PullData | null, runs: Banner[], pulls: Pull[], maxed: Set<string>): FillerNeeds {
  const featured = new Map<string, ItemInfo>()
  const candidates = new Map<string, ItemInfo>()
  let have: number | null = null
  if (data) {
    for (const run of runs) {
      if (!bannerType(cfg, run.type)?.rates) continue
      const logged = pulls.filter((p) => p.bannerId === run.id && !p.free).length
      if (logged >= run.pulls) continue
      const pools = fillerPools(cfg, data, run, maxed)
      for (const i of pools.unconfirmed) featured.set(i.name.toLowerCase(), i)
      if (pools.offRate.length < MIN_FILLER_POOL) {
        have = Math.min(have ?? Infinity, pools.offRate.length)
        for (const i of pools.candidates) candidates.set(i.name.toLowerCase(), i)
      }
    }
  }
  return { featured: [...featured.values()], have, candidates: [...candidates.values()], count: featured.size + (have != null ? 1 : 0) }
}

export function isFiller(p: Pull): boolean {
  return p.id.startsWith('filler:')
}
