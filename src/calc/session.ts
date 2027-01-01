import type { PullConfig, PullKind } from '../games/types'
import type { DataBanner, EndNote, PullData } from '../games/pulldata'
import type { Banner, Pull } from '../db/types'
import { addDays } from '../lib/dates'
import type { VersionList } from './patches'
import { bannerType, currentPity, firstDay, isStandard, lastPulledRun, nameKey, nextIsFeatured, partAt, pityGroup, pulledParts, pullsBefore, runEnd, sameBanner, sortRuns, startFor, withStart, type PityState } from './pulls'

// Live logging: picking the banner to pull on, the pull counter, quick picks for the slots,
// and filler for unlogged pulls (made up on display, never saved).

/** A banner the user can pull on: one from the built-in list, or a standard banner. */
export interface BannerChoice {
  type: string
  name: string
  startDate: string
  endDate: string
  /** The end date is an estimate, or not known yet. */
  endNote?: EndNote
  /** The moments it opens and closes, where more than the day is known (see DataBanner). */
  opens?: string
  closes?: string
  featured: string[]
  featuredMinor: string[]
  /** Banner name as the game calls it ("Ballad in Goblets"), for display. */
  title: string
}

/** Run name for a banner: its featured units ("Furina", "Splendor of Tranquil Waters & Absolution"), its title where it goes by that, or the type name for standard. */
export function runName(cfg: PullConfig, b: Pick<BannerChoice, 'type' | 'featured'> & { title?: string }): string {
  if (b.title && bannerType(cfg, b.type)?.titled) return b.title
  return b.featured.length ? b.featured.join(' & ') : (bannerType(cfg, b.type)?.name ?? b.type)
}

export function choiceFromData(cfg: PullConfig, [type, start, end, featured, featuredMinor, title, endNote, times]: DataBanner): BannerChoice {
  return { type, name: runName(cfg, { type, featured, title }), startDate: start, endDate: end, featured, featuredMinor, title, ...(endNote ? { endNote } : {}), ...(times?.[0] ? { opens: times[0] } : {}), ...(times?.[1] ? { closes: times[1] } : {}) }
}

// Whether a banner is running goes by the moment (`now`, in ms) where its times are known, and by the day
// where they aren't. Without `now` it's only the day. Always pass it in the app: banners don't change at midnight.

export const hasOpened = (b: BannerChoice, today: string, now?: number): boolean => (now != null && b.opens ? now >= Date.parse(b.opens) : b.startDate <= today)
export const isOver = (b: BannerChoice, today: string, now?: number): boolean => (now != null && b.closes ? now > Date.parse(b.closes) : !!b.endDate && b.endDate < today)

/**
 * Every built-in banner with an end date: a banner listed without one runs until the day before
 * the next banner of its type starts (the newest one has no end yet), unless its end is marked unknown.
 */
export function withEnds(cfg: PullConfig, data: PullData): BannerChoice[] {
  const list = data.banners.map((b) => choiceFromData(cfg, b))
  return list.map((b) => {
    if (b.endDate || b.endNote === 'unknown') return b
    const next = list.filter((o) => o.type === b.type && o.startDate > b.startDate).map((o) => o.startDate).sort()[0]
    return next ? { ...b, endDate: addDays(next, -1) } : b
  })
}

/**
 * For a banner with no end date yet that lasts a number of other banners (BannerType.lasts): how
 * many are left, the one running now included.
 */
export function cyclesLeft(cfg: PullConfig, data: PullData, b: BannerChoice, today: string, now?: number): number | undefined {
  const lasts = bannerType(cfg, b.type)?.lasts
  if (!lasts || b.endNote !== 'unknown') return undefined
  // Two that start together can be listed a day apart (time zones).
  const over = withEnds(cfg, data)
    .filter((o) => o.type === lasts.of && o.startDate >= addDays(b.startDate, -1))
    .filter((o) => isOver(o, today, now))
  return Math.max(1, lasts.banners - over.length)
}

/**
 * Banners running on `today`, then the banner types without featured units (standard). Newest
 * first, after any never-featured-before ones where the type asks for that (see BannerType.newFirst).
 */
export function bannersNow(cfg: PullConfig, data: PullData, today: string, now?: number): BannerChoice[] {
  const list = withEnds(cfg, data)
  const isNew = (b: BannerChoice) =>
    !!bannerType(cfg, b.type)?.newFirst && !list.some((o) => o.startDate < b.startDate && o.featured.some((n) => b.featured.includes(n)))
  const live = list
    .filter((b) => hasOpened(b, today, now) && !isOver(b, today, now))
    .sort((a, b) => Number(isNew(b)) - Number(isNew(a)) || b.startDate.localeCompare(a.startDate))
  return [...live, ...standardChoices(cfg)]
}

/** Banner types with no featured units: one ongoing run each, from the start of time. */
export function standardChoices(cfg: PullConfig): BannerChoice[] {
  return cfg.bannerTypes
    .filter(isStandard)
    .map((t) => ({ type: t.id, name: t.name, startDate: '2000-01-01', endDate: '', featured: [], featuredMinor: [], title: t.name }))
}

/**
 * For games without a built-in banner list: the user's limited banners that can still be running,
 * newest first. That's the newest of each type, if it started in the version live today.
 */
export function recentRuns(cfg: PullConfig, runs: Banner[], versions: VersionList | undefined, today: string): BannerChoice[] {
  const since = versions?.filter(([, start]) => start <= today).at(-1)?.[1]
  if (!since) return []
  return cfg.bannerTypes
    .filter((t) => !isStandard(t) && !t.retired && !t.outside)
    .flatMap((t) => sortRuns(runs.filter((r) => r.type === t.id && r.startDate <= today)).slice(-1))
    .filter((r) => r.startDate >= since)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .map((r) => ({ type: r.type, name: r.name, startDate: r.startDate, endDate: '', featured: r.featured, featuredMinor: r.featuredMinor, title: '' }))
}

/** Every built-in banner, newest first (for logging an older one). */
export function allBanners(cfg: PullConfig, data: PullData): BannerChoice[] {
  return withEnds(cfg, data).sort((a, b) => b.startDate.localeCompare(a.startDate) || a.type.localeCompare(b.type))
}

/**
 * The run already logged for this banner, if any (same type and featured units, starting the same
 * day; standard: same type). The run's own name can be anything ("Herrscher of Time Equipment").
 * The newest one, if the banner has several entries.
 */
export function findRun(cfg: PullConfig, runs: Banner[], b: BannerChoice): Banner | undefined {
  const type = bannerType(cfg, b.type)
  // These run one at a time, and a saved one only features what the player chose.
  if (type?.titled) return sortRuns(runs.filter((r) => r.type === b.type && r.startDate === b.startDate)).at(-1)
  const standard = isStandard(type)
  const mine = runs.filter((r) => r.type === b.type && (standard || ((r.startDate === b.startDate || type?.openEnded) && (nameKey(r.name) === nameKey(b.name) || (b.featured.length > 0 && sameNames(r.featured, b.featured))))))
  return standard ? mine[0] : sortRuns(mine).at(-1)
}

/** Whether a banner is running on `today`, as far as the built-in list knows (one added by hand has no end date). */
function isRunning(b: BannerChoice, today: string, now?: number): boolean {
  return hasOpened(b, today, now) && (b.endDate ? !isOver(b, today, now) : b.endNote === 'unknown')
}

/** Where a banner is picked up: what the picker shows, and whether that takes a new entry. */
export interface PickUp {
  /** The banner's latest entry, if it has one. */
  last: Banner | undefined
  /** Pulls go on in that entry. False: a new one, as the banner has none yet or another one that shares its pity was pulled on since. */
  goesOn: boolean
  /** Pulls on the banner so far, over all its entries. */
  pulls: number
  pity: number
  /** The next top-rarity pull is a featured one for sure. */
  sure: boolean
}

export function pickUp(cfg: PullConfig, b: BannerChoice, runs: Banner[], pulls: Pull[], today: string, now?: number): PickUp {
  const last = findRun(cfg, runs, b)
  if (!last) {
    const run = newRun(cfg, b, runs, pulls, today, now)
    return { last, goesOn: false, pulls: 0, pity: run.startPity, sure: run.startGuaranteed || !!bannerType(cfg, b.type)?.firstSure }
  }
  const total = pullsBefore(cfg, runs, last) + last.pulls
  // An older banner is being filled in, not gone back to.
  const latest = isRunning(b, today, now) && bannerType(cfg, b.type)?.carries !== false ? lastPulledRun(cfg, b.type, runs, pulls) : undefined
  if (latest && !sameBanner(cfg, latest, last)) {
    const start = startFor(cfg, b.type, runs, pulls)
    // As a run with nothing on it yet, so it goes by the pity from the other banner and the pulls on this one.
    const again: Banner = { ...last, id: '', joined: undefined, startPity: start.pity, startGuaranteed: start.guaranteed, pulls: 0, createdAt: '9999' }
    return { last, goesOn: false, pulls: total, pity: start.pity, sure: nextIsFeatured(cfg, again, pulls, [...runs, again]) }
  }
  return { last, goesOn: true, pulls: total, pity: runEnd(cfg, last, pulls).pity, sure: nextIsFeatured(cfg, last, pulls, runs) }
}

/**
 * A new run for this banner, starting where the history leaves its pity group. `today`: a banner
 * running now carries on from the last one pulled on, even if that one began later.
 */
export function newRun(
  cfg: PullConfig,
  b: BannerChoice,
  runs: Banner[],
  pulls: Pull[],
  today?: string,
  now?: number,
): Omit<Banner, 'id' | 'gameId' | 'createdAt' | 'updatedAt'> {
  // Only runs before this banner count (when logging an older banner after newer ones).
  const live = today != null && isRunning(b, today, now)
  // It can open the evening before its first day: then others that opened with it count too.
  const until = live && today > b.startDate ? today : b.startDate
  const before = live ? runs.filter((r) => firstDay(r, pulls) <= until) : runs.filter((r) => r.startDate <= b.startDate)
  const start = startFor(cfg, b.type, before, pulls)
  // Another entry for the same banner keeps what the first one has (the rate-ups the player chose).
  const same = findRun(cfg, runs, b) ?? b
  return {
    type: b.type,
    name: same.name,
    startDate: b.startDate,
    ...(live ? { pulledFrom: today } : {}),
    featured: same.featured,
    featuredMinor: same.featuredMinor,
    startPity: start.pity,
    startGuaranteed: start.guaranteed,
    pulls: 0,
  }
}

const sameNames = (a: string[], b: string[]) => {
  const names = new Set(a.map(nameKey))
  return names.size === new Set(b.map(nameKey)).size && b.every((n) => names.has(nameKey(n)))
}

/**
 * The built-in banner a run was pulled on: same type and first day, and the same featured units.
 * If none matches exactly, one that features all of the run's units and more (an older built-in
 * list was missing some).
 */
export function builtInBanner(cfg: PullConfig, list: BannerChoice[], run: Banner): BannerChoice | undefined {
  const anyDay = bannerType(cfg, run.type)?.openEnded
  const sameDay = list.filter((b) => b.type === run.type && (anyDay || b.startDate === run.startDate))
  // Started before its featured units were known (Arknights' standard banner, one at a time).
  if (!run.featured.length) return sameDay.length === 1 ? sameDay[0] : undefined
  return (
    sameDay.find((b) => sameNames(b.featured, run.featured)) ??
    sameDay.find((b) => run.featured.every((n) => b.featured.some((x) => x.toLowerCase() === n.toLowerCase())))
  )
}

/**
 * Runs saved before their banner got a type of its own (BannerType.splitFrom), moved to it, and what
 * that changes for the starts of others: pity no longer goes from one kind to the other. A start is
 * only changed if it's what the run before left; one the user set differently is left alone.
 */
function movedRuns(cfg: PullConfig, list: BannerChoice[], runs: Banner[], pulls: Pull[]): Map<string, Banner> {
  const out = new Map<string, Banner>()
  for (const run of runs) {
    const own = list.filter((b) => bannerType(cfg, b.type)?.splitFrom === run.type)
    if (!own.length || !run.featured.length || builtInBanner(cfg, list, run)) continue
    const b = own.map((o) => o.type).filter((t, i, all) => all.indexOf(t) === i).map((type) => builtInBanner(cfg, own, { ...run, type })).find((x) => !!x)
    if (b) out.set(run.id, { ...run, type: b.type })
  }
  if (!out.size) return out
  const before = pulledParts(runs, pulls)
  // By pity group: the last part so far, as saved and by the old types, and as it is now.
  const was = new Map<string, PityState>()
  const is = new Map<string, PityState>()
  const none: PityState = { pity: 0, guaranteed: false }
  const end = (run: Banner): PityState => currentPity(cfg, [run], before.pulls).get(pityGroup(cfg, run.type)) ?? none
  for (const { run, of, part } of before.list) {
    const type = out.get(of.id)?.type ?? run.type
    const [oldGroup, newGroup] = [pityGroup(cfg, run.type), pityGroup(cfg, type)]
    const [left, right] = [was.get(oldGroup) ?? none, is.get(newGroup) ?? none]
    const startPity = run.startPity === left.pity ? right.pity : run.startPity
    const startGuaranteed = run.startGuaranteed === left.guaranteed ? right.guaranteed : run.startGuaranteed
    if (startPity !== run.startPity || startGuaranteed !== run.startGuaranteed) out.set(of.id, withStart(out.get(of.id) ?? of, part, startPity, startGuaranteed))
    was.set(oldGroup, end(run))
    is.set(newGroup, end({ ...run, type, startPity, startGuaranteed }))
  }
  return out
}

/**
 * Saved runs whose featured units differ from the (since corrected) built-in list, corrected.
 * A pull that was tagged a loss can turn into a win, so a later run that started where the
 * wrong one ended moves along; one the user set differently is left alone.
 */
export function correctedRuns(cfg: PullConfig, data: PullData, saved: Banner[], pulls: Pull[]): Banner[] {
  const list = withEnds(cfg, data)
  const fixed = movedRuns(cfg, list, saved, pulls)
  const runs = saved.map((r) => fixed.get(r.id) ?? r)
  for (const run of runs) {
    const b = builtInBanner(cfg, list, run)
    if (!b || bannerType(cfg, run.type)?.choose) continue
    const featuredOk = sameNames(b.featured, run.featured)
    // An empty built-in list just means the lower-rarity ones aren't known, unless the list was wrong.
    // HI3's are the stigmata, and a saved run may list only the ones that came: leave those.
    const minorOk = bannerType(cfg, run.type)?.featuredPity || sameNames(b.featuredMinor, run.featuredMinor) || (featuredOk && !b.featuredMinor.length)
    if (featuredOk && minorOk) continue
    fixed.set(run.id, {
      ...run,
      name: !featuredOk && run.name === runName(cfg, run) ? b.name : run.name,
      featured: featuredOk ? run.featured : b.featured,
      featuredMinor: minorOk ? run.featuredMinor : b.featuredMinor,
    })
  }
  const parts = pulledParts(runs, pulls)
  const last = new Map<string, { was: Banner; now: Banner }>() // pity group → the one before, as saved and as corrected
  for (const { run, of, part } of parts.list) {
    const group = pityGroup(cfg, run.type)
    const prev = last.get(group)
    const right = fixed.get(of.id)
    let now = right ? { ...run, featured: right.featured, featuredMinor: right.featuredMinor } : run
    if (prev && prev.was !== prev.now) {
      const was = runEnd(cfg, prev.was, parts.pulls).guaranteed
      const is = runEnd(cfg, prev.now, parts.pulls).guaranteed
      if (was !== is && run.startGuaranteed === was) {
        now = { ...now, startGuaranteed: is }
        fixed.set(of.id, withStart(right ?? of, part, run.startPity, is))
      }
    }
    last.set(group, { was: run, now })
  }
  return [...fixed.values()]
}

/**
 * The date to save with a pull logged today. A banner that's over wasn't pulled on today: such a
 * pull gets the date of the last dated pull before it on the banner, or none (it then counts
 * from the banner's first day).
 */
export function pullDate(cfg: PullConfig, data: PullData | null, run: Banner, pulls: Pull[], n: number, today: string): string | undefined {
  const end = data ? builtInBanner(cfg, withEnds(cfg, data), run)?.endDate : undefined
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
export function setPity(cfg: PullConfig, run: Banner, pulls: Pull[], pity: number): Pick<Banner, 'startPity' | 'pulls' | 'joined'> {
  const top = cfg.rarities[0]
  const tops = pulls.filter((p) => p.bannerId === run.id && p.rarity === top && !p.free).map((p) => p.n)
  const p = Math.max(0, Math.round(pity))
  // Merged entries: the pity carried into the last one is what counts, until a top-rarity pull in it.
  const part = partAt(run, run.pulls)
  if (part && !tops.some((n) => n > part.after)) {
    const carried = Math.max(0, p - (run.pulls - part.after))
    const { joined } = withStart(run, run.joined!.indexOf(part) + 1, carried, part.startGuaranteed)
    return { startPity: run.startPity, joined, pulls: part.after + p - carried }
  }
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

/** Past limiteds a loss can give on this banner: featured on the last few of its type (Endfield's Chartered banners), latest first. */
function pastLimiteds(cfg: PullConfig, data: PullData, run: Banner): string[] {
  const count = bannerType(cfg, run.type)?.lossToLimited
  if (!count) return []
  const before = data.banners.filter((b) => b[0] === run.type && b[1] < run.startDate).sort((a, b) => b[1].localeCompare(a[1]))
  return before.slice(0, count).flatMap((b) => b[3])
}

/** Quick picks: how many recent lower-rarity pulls are offered on a banner without lower-rarity rate-ups. */
const RECENT_PICKS = 8

/**
 * Quick picks for a slot, most likely first: the featured top-rarity units, the featured
 * lower-rarity ones, past limiteds where a loss can go to them, then the standard top-rarity pool. Other lower-rarity items are all equally unlikely, so they're found by typing;
 * only a banner without rate-ups of that rarity offers a few the user pulled lately.
 * Names not in the game data (and logged before) keep their logged rarity and kind. Where nothing
 * else of note drops (BannerType.onlyFeatured), just the banner's own items and its extra picks.
 * `valid` (see validItems) leaves out recent pulls this banner can't give.
 */
export function quickPicks(cfg: PullConfig, data: PullData, run: Banner, history: Pull[], valid: Set<string> | null = null): ItemInfo[] {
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
  const type = bannerType(cfg, run.type)
  for (const i of type?.extraPicks ?? []) add(i)
  for (const n of data.also?.[`${run.type}|${run.startDate}`] ?? []) add(index.get(n.toLowerCase()))
  if (type?.onlyFeatured) return [...out.values()]
  const recent = [...history]
    .filter((p) => !valid || valid.has(p.name.toLowerCase()))
    .filter((p) => p.rarity === mid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const mids = run.featuredMinor.length ? 0 : RECENT_PICKS
  const seen = new Set<string>()
  for (const p of recent) {
    if (!seen.has(p.name.toLowerCase()) && seen.size >= mids) continue
    seen.add(p.name.toLowerCase())
    add(index.get(p.name.toLowerCase()) ?? { name: p.name, rarity: p.rarity, kind: p.kind })
  }
  for (const n of [...pastLimiteds(cfg, data, run), ...(data.standard[kind] ?? [])]) add(index.get(n.toLowerCase()) ?? { name: n, rarity: top, kind })
  if (isStandard(type)) return [...out.values()]
  for (const [n, since] of Object.entries(data.lossOnly ?? {})) {
    const info = index.get(n.toLowerCase())
    if (info?.kind === kind && since <= run.startDate) add(info)
  }
  return [...out.values()]
}

/** What the banner's spark shop sells, with its costs: the featured units, then the older ones the lists know of. */
export function sparkChoices(cfg: PullConfig, data: PullData | null, run: Banner): { item: ItemInfo; cost: number }[] {
  const type = bannerType(cfg, run.type)
  if (!type?.shop) return []
  const index = data ? itemIndex(data) : new Map<string, ItemInfo>()
  const [top, mid] = cfg.rarities
  const item = (name: string, rarity: number) => index.get(name.toLowerCase()) ?? { name, rarity, kind: type.kind }
  const older = Object.entries(data?.shops?.[`${run.type}|${run.startDate}`] ?? {}).sort((a, b) => Number(b[0]) - Number(a[0]))
  return [
    ...run.featured.map((n) => ({ item: item(n, top), cost: type.shop!.top })),
    ...run.featuredMinor.map((n) => ({ item: item(n, mid ?? top), cost: type.shop!.mid })),
    ...older.flatMap(([cost, names]) => names.map((n) => ({ item: item(n, top), cost: Number(cost) }))),
  ]
}

/**
 * Lower-case names of everything a banner can give, by the game's rules, or null when that isn't
 * known (HI3's part 1 supplies). Where only a part isn't known, that part leaves nothing out.
 * `today`: a standard banner never ends, so what counts is what's in it now.
 */
export function validItems(cfg: PullConfig, data: PullData, run: Banner, today: string): Set<string> | null {
  const type = bannerType(cfg, run.type)
  if (!type) return null
  const key = `${run.type}|${run.startDate}`
  const out = new Set<string>()
  const add = (names: string[]) => names.forEach((n) => out.add(n.toLowerCase()))
  add([...run.featured, ...run.featuredMinor, ...(type.extraPicks ?? []).map((i) => i.name), ...(data.also?.[key] ?? [])])
  if (type.onlyFeatured) return out
  if (!data.topPools && !Object.values(data.standard).some((l) => l?.length)) return null

  const [top, mid, ...low] = cfg.rarities
  const standard = isStandard(type)
  const kinds = type.rates?.midKinds ?? (Object.keys(cfg.kinds) as PullKind[])
  const pool = type.pool ? data.topPools?.[type.pool] : undefined
  const inPool = pool && new Set(pool.map((n) => n.toLowerCase()))
  const of = (rarity: number, kind: PullKind) => data.items[kind]?.[rarity] ?? []

  // Top rarity, unless it's only ever a featured one.
  if (type.rateUp !== 1 && !type.dated) {
    const featured = new Set(data.banners.flatMap((b) => b[3]).map((n) => n.toLowerCase()))
    for (const kind of standard ? kinds : [type.kind]) {
      if (inPool) add(of(top, kind).filter((n) => inPool.has(n.toLowerCase())))
      else if (data.standard[kind]?.length) add(data.standard[kind]!)
      // Not listed (Endfield's weapons): anything that never had a banner of its own.
      else add(of(top, kind).filter((n) => !featured.has(n.toLowerCase())))
      if (!standard) add(Object.entries(data.lossOnly ?? {}).flatMap(([n, since]) => (since <= run.startDate && of(top, kind).includes(n) ? [n] : [])))
    }
    add(pastLimiteds(cfg, data, run))
  }
  if (mid != null && type.rates?.midRateUp !== 1) {
    const random = randomMids(cfg, data, run, standard && !type.dated ? today : run.startDate)
    for (const kind of kinds) add(of(mid, kind).filter((n) => !random || random.has(n.toLowerCase())))
  }
  for (const rarity of low) for (const kind of kinds) add(of(rarity, kind))
  return out
}

/** Items whose name contains the text, best matches (name starts with it) first. `valid`: only these (see validItems). */
export function searchItems(data: PullData, text: string, limit = 12, shown: (name: string) => string = (n) => n, valid: Set<string> | null = null): ItemInfo[] {
  const q = text.trim().toLowerCase()
  if (!q) return []
  const all = [...itemIndex(data).values()].filter((i) => !valid || valid.has(i.name.toLowerCase())).filter((i) => i.name.toLowerCase().includes(q) || shown(i.name).toLowerCase().includes(q))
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

/** Lower-case names of the second-rarity items a run can give at random on a day (rate-ups aside), or null when not known. */
function randomMids(cfg: PullConfig, data: PullData, run: Banner, day = run.startDate): Set<string> | null {
  const pool = data.midPools?.[bannerType(cfg, run.type)?.pool ?? '']
  if (pool) return new Set(pool.map((n) => n.toLowerCase()))
  if (!data.midPool) return null
  const names = Object.entries(data.midPool).flatMap(([since, list]) => (since <= day ? list : []))
  const standard = isStandard(bannerType(cfg, run.type))
  return new Set([...names, ...(standard ? (data.midStandard ?? []) : [])].map((n) => n.toLowerCase()))
}

/**
 * What the filler may use for a banner's second-rarity pulls: its featured units and the ones it
 * can give at random, if known to be maxed. `settled`: names there's nothing to ask about (a
 * lower level is known from the history, or copies are tracked so they never count as maxed).
 */
export function fillerPools(
  cfg: PullConfig,
  data: PullData,
  run: Banner,
  maxed: Set<string>,
  settled: Set<string> = new Set(),
): { featured: ItemInfo[]; offRate: ItemInfo[]; unconfirmed: ItemInfo[]; candidates: ItemInfo[] } {
  const type = bannerType(cfg, run.type)
  const mid = cfg.rarities[1]
  const kinds = type?.rates?.midKinds ?? (Object.keys(cfg.kinds) as PullKind[])
  const index = itemIndex(data)
  const random = randomMids(cfg, data, run)
  const featuredNames = new Set(run.featuredMinor.map((n) => n.toLowerCase()))
  const featuredAll = run.featuredMinor.map((n) => index.get(n.toLowerCase()) ?? { name: n, rarity: mid, kind: type?.kind ?? 'character' })
  const pool = [...index.values()].filter((i) => {
    const name = i.name.toLowerCase()
    return i.rarity === mid && kinds.includes(i.kind) && !featuredNames.has(name) && (!random || random.has(name))
  })
  const known = (i: ItemInfo) => maxed.has(i.name.toLowerCase())
  const askable = (i: ItemInfo) => !known(i) && !settled.has(i.name.toLowerCase())
  return {
    featured: featuredAll.filter(known),
    unconfirmed: featuredAll.filter(askable),
    offRate: pool.filter(known),
    candidates: pool.filter(askable),
  }
}

/**
 * Every second-rarity unit the filler could use in this game: the ones banners give at random,
 * plus the featured ones on the user's banners. Not the `settled` ones (see fillerPools).
 */
export function maxedChoices(cfg: PullConfig, data: PullData, runs: Banner[], settled: Set<string>): ItemInfo[] {
  const mid = cfg.rarities[1]
  const pools = data.midPool ?? data.midPools
  const random = pools ? new Set([...Object.values(pools).flat(), ...(data.midStandard ?? [])].map((n) => n.toLowerCase())) : null
  const featured = new Set(runs.flatMap((r) => r.featuredMinor.map((n) => n.toLowerCase())))
  return [...itemIndex(data).values()].filter((i) => {
    const name = i.name.toLowerCase()
    return i.rarity === mid && !settled.has(name) && (!random || random.has(name) || featured.has(name))
  })
}

/**
 * Pull numbers where an unlogged pull must have been second rarity: the logged ones leave a gap
 * longer than the banner's "every 10" allows. Just enough of them to close each gap, at steady
 * random places. Any logged second-rarity-or-better pull counts, so a 5★ that pushes the sure 4★
 * back isn't a broken rule. How far the previous banner got isn't known, so the first one may
 * come as late as pull 10. `before`: pulls on the banner in earlier entries, for rules that
 * only count once per banner.
 */
export function missingMids(cfg: PullConfig, run: Banner, logged: Pull[], before = 0): number[] {
  const { midEvery: every, midOnce } = bannerType(cfg, run.type)?.rates ?? {}
  const mid = cfg.rarities[1]
  if (!every || mid == null || (midOnce && before > 0)) return []
  const mine = logged.filter((p) => p.bannerId === run.id && !p.free)
  const taken = new Set(mine.map((p) => p.n))
  const ends = [...mine.filter((p) => p.rarity >= mid).map((p) => p.n), run.pulls + 1].sort((a, b) => a - b)
  const out: number[] = []
  let last = 0
  for (const end of midOnce ? ends.slice(0, 1).map((n) => Math.min(n, every + 1)) : ends) {
    while (end - last > every) {
      // The earliest place that still lets the fewest possible close the rest of the gap.
      const left = Math.ceil((end - last) / every) - 1
      const free = (from: number) => Array.from({ length: last + every - from + 1 }, (_, i) => from + i).filter((n) => n < end && !taken.has(n))
      const best = free(Math.max(last + 1, end - every * left))
      const places = best.length ? best : free(last + 1)
      if (places.length) {
        last = places[hash(`${run.id}|${last}|mid`) % places.length]
        out.push(last)
      } else last += every // every pull here is logged as something else: leave the log as it is
    }
    last = end
  }
  return out
}

/**
 * Made-up pulls for the counted pulls the user didn't log, so a run reads as complete (e.g. full
 * 10-pulls for a results card). Not saved, and they never count for pity or dupes; ids start
 * with "filler:". They're the lowest rarity, except where the logged pulls alone would break the
 * banner's "every 10" rule (see missingMids): there a second-rarity unit from `maxed` is used (an
 * unlogged 4★ is most likely a dupe the user didn't bother logging), featured ones at the rate-up
 * chance. Top-rarity pulls are never made up. The same log always gives the same result.
 */
export function fillerPulls(cfg: PullConfig, data: PullData, run: Banner, logged: Pull[], maxed: Set<string> = new Set(), before = 0): Pull[] {
  const type = bannerType(cfg, run.type)
  const kind = type?.kind ?? 'character'
  const lowList = data.filler[kind]?.length ? data.filler[kind]! : (Object.values(data.filler).find((l) => l?.length) ?? [])
  const lowKind = data.filler[kind]?.length ? kind : ((Object.keys(data.filler) as PullKind[]).find((k) => data.filler[k]?.length) ?? kind)
  const low = cfg.rarities[cfg.rarities.length - 1]
  const mids = new Set(missingMids(cfg, run, logged, before))
  const pools = mids.size ? fillerPools(cfg, data, run, maxed) : null
  const taken = new Set(logged.filter((p) => p.bannerId === run.id && !p.free).map((p) => p.n))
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
  for (let n = 1; n <= run.pulls; n++) {
    if (taken.has(n)) continue
    if (pools && mids.has(n)) {
      const up = pools.featured.length > 0 && chance(`${run.id}|${n}|up`) < (type?.rates?.midRateUp ?? 0)
      const list = up ? pools.featured : pools.offRate.length ? pools.offRate : pools.featured
      if (list.length) {
        const item = list[hash(`${run.id}|${n}|pick`) % list.length]
        out.push(make(n, item.name, item.rarity, item.kind))
        continue
      }
    }
    if (lowList.length) out.push(make(n, lowList[hash(`${run.id}|${n}`) % lowList.length], low, lowKind))
  }
  return out
}

/** What the filler wants confirmed for a set of banners: unconfirmed featured units, and more maxed units where too few are known. */
export interface FillerNeeds {
  /** Featured second-rarity units not known to be maxed, on banners that need a made-up one. */
  featured: ItemInfo[]
  /** Fewest maxed off-rate units any of those banners has (when below MIN_FILLER_POOL and more could be confirmed). */
  have: number | null
}

export function fillerNeeds(cfg: PullConfig, data: PullData | null, runs: Banner[], pulls: Pull[], maxed: Set<string>, settled: Set<string> = new Set()): FillerNeeds {
  const featured = new Map<string, ItemInfo>()
  let have: number | null = null
  if (data) {
    for (const run of runs) {
      if (!missingMids(cfg, run, pulls, pullsBefore(cfg, runs, run)).length) continue
      const pools = fillerPools(cfg, data, run, maxed, settled)
      for (const i of pools.unconfirmed) featured.set(i.name.toLowerCase(), i)
      if (pools.offRate.length < MIN_FILLER_POOL && pools.candidates.length) have = Math.min(have ?? Infinity, pools.offRate.length)
    }
  }
  return { featured: [...featured.values()], have }
}

export function isFiller(p: Pull): boolean {
  return p.id.startsWith('filler:')
}
