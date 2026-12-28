import type { BannerType, DupeRule, PullConfig, PullKind } from '../games/types'
import type { Banner, Pull } from '../db/types'

// Pull history: pity, 50/50 outcomes and dupe tags, worked out from banner runs and their
// logged pulls. Logs can be partial (only the pulls the user cared about), so everything
// counts from pull numbers, never from how many pulls are stored.

/** How a top-rarity pull went on a banner with featured units. */
export type Outcome =
  /** Featured, won the rate-up. */
  | 'win'
  /** Featured because the last one was lost (or the run started guaranteed). */
  | 'guaranteed'
  /** Featured because the banner's spark count was reached (Endfield's 120). */
  | 'spark'
  /** Lost to a standard unit. */
  | 'lost'
  /** Lost the rate-up, but to a past limited unit (Endfield): still a loss, maybe a wanted one. */
  | 'lostLimited'

export interface DupeTag {
  /** "New", "C3", "R2", "C6+", or null when the level isn't known. */
  label: string | null
  /** Which copy, for items whose copies are tracked, from the 2nd on (null otherwise): shown as its own tag, "x7". */
  copy: number | null
  isNew: boolean
  /** Level counted across copies (null when unknown). */
  level: number | null
  /** Past the highest level and copies not tracked (a dupe that does nothing, e.g. a C6+ 4★). */
  pastMax: boolean
}

export interface PullRow {
  pull: Pull
  run: Banner
  /** Top rarity (5★, S, 6★…). */
  top: boolean
  /** The number shown for it: pity at that pull, or its place on the banner (see BannerType.numberBy). */
  number: number
  /** Pulls it took (top rarity only, free pulls excluded). */
  pity: number | null
  /** Top-rarity pulls on banners with featured units only. */
  outcome: Outcome | null
  /** Featured lower-rarity unit (a 4★ rate-up). */
  featuredMinor: boolean
  dupe: DupeTag
  /** Made up to fill an unlogged pull (display only). */
  filler?: boolean
}

export function bannerType(cfg: PullConfig, id: string): BannerType | undefined {
  return cfg.bannerTypes.find((b) => b.id === id)
}

/**
 * A standard banner: nothing on it is featured, and it always runs, so it's logged as one ongoing
 * run. HI3's supplies have no 50/50 odds either, but they are limited banners.
 */
export function isStandard(type: BannerType | undefined): boolean {
  return type?.rateUp == null && !type?.featuredPity && !type?.retired && !type?.dated && !type?.outside
}

export function pityGroup(cfg: PullConfig, typeId: string): string {
  return bannerType(cfg, typeId)?.pityGroup ?? typeId
}

/** A name for comparing: capitals and curly or straight apostrophes make no difference. */
export function nameKey(name: string): string {
  return name.replace(/[’‘]/g, "'").toLowerCase()
}

/** Runs oldest first. */
export function sortRuns(runs: Banner[]): Banner[] {
  return [...runs].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

/** The first day a run was pulled on, as far as is known: its first dated pull, else the banner's first day. */
export function firstDay(run: Banner, pulls: Pull[]): string {
  let day = ''
  for (const p of pulls) if (p.bannerId === run.id && p.date && (!day || p.date < day)) day = p.date
  return day > run.startDate ? day : run.startDate
}

/**
 * Runs in the order they were started on. Banners that share pity can overlap and start on different
 * days (Arknights), so the one that began last isn't always the one pulled on last.
 */
export function inPulledOrder(runs: Banner[], pulls: Pull[]): Banner[] {
  const day = new Map(runs.map((r) => [r.id, firstDay(r, pulls)]))
  return sortRuns(runs).sort((a, b) => day.get(a.id)!.localeCompare(day.get(b.id)!) || (a.startDate !== b.startDate ? a.createdAt.localeCompare(b.createdAt) : 0))
}

/** Pulls in the order they happened: by pull number; a free pull comes after the counted pull with its number. */
export function sortPulls(pulls: Pull[]): Pull[] {
  return [...pulls].sort(
    (a, b) => a.n - b.n || Number(a.free ?? false) - Number(b.free ?? false) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  )
}

/** Writes a rarity the game's way: "5★", or ZZZ's "S". */
export function rarityName(cfg: PullConfig, rarity: number): string {
  return cfg.rarityNames?.[rarity] ?? `${rarity}★`
}

/** Lower-case names of the items whose extra copies are tracked: the game's defaults with the user's switches on top. */
export function copyNames(cfg: PullConfig, switches: Record<string, boolean> = {}): Set<string> {
  const out = new Set((cfg.copyItems ?? []).map((n) => n.toLowerCase()))
  for (const [name, on] of Object.entries(switches)) {
    if (on) out.add(name.toLowerCase())
    else out.delete(name.toLowerCase())
  }
  return out
}

/**
 * Dupe tags as a chain: the first copy of something is New, each later copy is one more than
 * the copy before it. A hand-set tag (a level, New, or "not new, level unknown") replaces the
 * worked-out one and later copies count on from it. `pulls` must be in the order they happened.
 * `copies`: lower-case names whose extra copies are tracked (past the max, a new copy starts).
 */
export function dupeTags(cfg: PullConfig, pulls: Pull[], copies: Set<string> = copyNames(cfg)): Map<string, DupeTag> {
  const last = new Map<string, number | 'unknown'>() // `${kind}|${name}` → level of the latest copy
  const out = new Map<string, DupeTag>()
  const materials = new Set((cfg.materials ?? []).map(nameKey))
  for (const p of pulls) {
    if (materials.has(nameKey(p.name))) {
      out.set(p.id, { label: null, copy: null, isNew: false, level: null, pastMax: false })
      continue
    }
    const rule = kindInfo(cfg, p.kind).dupe
    const name = p.name.toLowerCase()
    const key = `${p.kind}|${nameKey(p.name)}`
    const prev = last.get(key)
    let level: number | 'unknown'
    let isNew = false
    if (typeof p.dupe === 'number') level = p.dupe
    else if (p.dupe === 'unknown') level = 'unknown'
    else if (p.dupe === 'new' || prev === undefined) {
      level = rule.start
      isNew = true
    } else level = prev === 'unknown' ? 'unknown' : prev + 1
    last.set(key, level)
    const tracked = copies.has(name)
    const split = level === 'unknown' ? null : splitCopies(rule, level, tracked)
    out.set(p.id, {
      label: isNew ? 'New' : split ? levelLabel(rule, split.level) : null,
      copy: split && split.copy > 1 ? split.copy : null,
      isNew,
      level: level === 'unknown' ? null : level,
      pastMax: level !== 'unknown' && level > rule.max && !tracked,
    })
  }
  return out
}

/** Copy number (1 = first) and level within it, when copies are tracked; else copy 1 and the level as is. */
export function splitCopies(rule: DupeRule, level: number, tracked = true): { copy: number; level: number } {
  if (!tracked || level <= rule.max) return { copy: 1, level }
  const span = rule.max - rule.start + 1
  return { copy: Math.floor((level - rule.start) / span) + 1, level: rule.start + ((level - rule.start) % span) }
}

/** The other way: a copy number and its level → one level counted across copies. */
export function joinCopies(rule: DupeRule, copy: number, level: number): number {
  return (copy - 1) * (rule.max - rule.start + 1) + level
}

/** "C3", or "C6+" past the max (or the rule's own names: "SS", "dupe"). */
export function levelLabel(rule: DupeRule, level: number): string {
  if (level > rule.max) return rule.pastMaxLabel ?? `${rule.labels?.[rule.max - rule.start] ?? `${rule.prefix}${rule.max}`}+`
  return rule.labels?.[level - rule.start] ?? `${rule.prefix}${level}`
}

/** The game's name and dupe rule for a kind (falls back to the first kind it lists). */
export function kindInfo(cfg: PullConfig, kind: PullKind): { name: string; dupe: DupeRule } {
  return cfg.kinds[kind] ?? Object.values(cfg.kinds)[0]!
}

/** Every kind a banner type is for. */
export function kindsOf(type: BannerType | undefined): PullKind[] | undefined {
  return type ? (type.kinds ?? [type.kind]) : undefined
}

/** Where a pity group stands after a run: pulls since the last top-rarity pull, and whether the next one is guaranteed featured. */
export interface PityState {
  pity: number
  guaranteed: boolean
}

/** The pity of counted pull `n`, given the pull numbers of the run's counted top-rarity pulls. */
function pityAt(run: Banner, tops: number[], n: number): number {
  const before = tops.filter((t) => t < n)
  return n - (before.length ? Math.max(...before) : -run.startPity)
}

/** The number shown for counted pull `n` of a run. `rows`: the run's logged pulls. */
export function pullNumber(cfg: PullConfig, run: Banner, rows: PullRow[], n: number): number {
  if (bannerType(cfg, run.type)?.numberBy === 'banner') return n
  const tops = rows.filter((r) => r.run.id === run.id && r.top && !r.pull.free).map((r) => r.pull.n)
  return pityAt(run, tops, n)
}

/** "pity 25", or "pull 25" where pulls are numbered by their place on the banner; "free pull". */
export function pullLabel(cfg: PullConfig, row: Pick<PullRow, 'pull' | 'run' | 'number'>): string {
  if (bannerType(cfg, row.run.type)?.outside) return bannerType(cfg, row.run.type)!.name.toLowerCase()
  if (row.pull.spark != null) return `bought for ${row.pull.spark} spark`
  if (row.pull.free) return 'free pull'
  return `${bannerType(cfg, row.run.type)?.numberBy === 'banner' ? 'pull' : 'pity'} ${row.number}`
}

/**
 * Pity the banner's rules don't allow, so something was logged wrong: the pity of each
 * top-rarity pull past the hard pity, and the pity the run ends at if a top-rarity pull should
 * have come by then (`pull` null). Empty when all is well.
 */
export function impossiblePity(cfg: PullConfig, run: Banner, pulls: Pull[]): { pull: Pull | null; pity: number }[] {
  const hard = bannerType(cfg, run.type)?.hardPity
  if (hard == null) return []
  const { rows, end } = walkRun(cfg, run, sortPulls(pulls.filter((p) => p.bannerId === run.id)))
  const out: { pull: Pull | null; pity: number }[] = rows.flatMap((r) => (r.pity != null && r.pity > hard ? [{ pull: r.pull, pity: r.pity }] : []))
  // The pull at hard pity itself is a sure one, so ending there means it's missing too.
  if (run.pulls > 0 && end.pity >= hard) out.push({ pull: null, pity: end.pity })
  return out
}

interface RunResult {
  rows: Omit<PullRow, 'dupe'>[]
  end: PityState
}

/** Pulls to go until the next top-rarity pull is a sure featured one (BannerType.focus), or null if none is left. */
function focusAt(type: BannerType, got: number, pulls: number): number | null {
  const at = type.focus?.[got]
  return at == null ? null : Math.max(0, at - pulls)
}

/** The featured units a run got, not counting one it was given. */
export function featuredGot(cfg: PullConfig, run: Banner, pulls: Pull[]): Set<string> {
  const featured = new Set(run.featured.map(nameKey))
  return new Set(pulls.filter((p) => p.bannerId === run.id && !p.free && p.rarity === cfg.rarities[0] && featured.has(nameKey(p.name))).map((p) => nameKey(p.name)))
}

/** Where a run stands with its banner's focus (see focusAt). */
export function focusLeft(cfg: PullConfig, run: Banner, pulls: Pull[]): number | null {
  const type = bannerType(cfg, run.type)
  return type ? focusAt(type, featuredGot(cfg, run, pulls).size, run.pulls) : null
}

/** Pulls to go until the banner gives its free featured unit; null if it has none or it was taken. */
export function claimLeft(cfg: PullConfig, run: Banner, pulls: Pull[]): number | null {
  const at = bannerType(cfg, run.type)?.claim
  if (at == null || pulls.some((p) => p.bannerId === run.id && p.free && p.spark == null && p.rarity === cfg.rarities[0])) return null
  return Math.max(0, at - run.pulls)
}

/** What's left to spend in the banner's spark shop: one per pull, minus what was bought. Below 0: the pull count is too low. */
export function sparkLeft(run: Banner, pulls: Pull[]): number {
  return pulls.reduce((left, p) => (p.bannerId === run.id ? left - (p.spark ?? 0) : left), run.pulls)
}

/** The featured unit a banner gives at a set number of pulls (BannerType.claim). */
export function isClaim(cfg: PullConfig, pull: Pull, run: Banner): boolean {
  return !!pull.free && pull.spark == null && pull.rarity === cfg.rarities[0] && bannerType(cfg, run.type)?.claim != null
}

/** Whether the next top-rarity pull is a featured one for sure. */
export function nextIsFeatured(cfg: PullConfig, run: Banner, pulls: Pull[]): boolean {
  return (bannerType(cfg, run.type)?.rateUp ?? 0) >= 1 || focusLeft(cfg, run, pulls) === 0 || runEnd(cfg, run, pulls).guaranteed
}

/** Pity and outcomes inside one run. Pulls must be in order. */
function walkRun(cfg: PullConfig, run: Banner, pulls: Pull[]): RunResult {
  const type = bannerType(cfg, run.type)
  const top = cfg.rarities[0]
  const featured = new Set(run.featured.map((n) => n.toLowerCase()))
  const minor = new Set(run.featuredMinor.map((n) => n.toLowerCase()))
  const standard = type?.lossToLimited ? new Set((cfg.standardPool ?? []).map((n) => n.toLowerCase())) : null
  // Pull number of the last top-rarity pull; before any, pity carried in counts as pulls before 0.
  let lastTop = -run.startPity
  let guaranteed = run.startGuaranteed
  const got = new Set<string>()
  let lastFeatured = 0
  const rows: Omit<PullRow, 'dupe'>[] = []
  for (const p of pulls) {
    const name = p.name.toLowerCase()
    // HI3 counts pity to the featured item itself; everywhere else to the top rarity.
    const isTop = type?.featuredPity ? featured.has(name) : p.rarity === top
    const claimed = isClaim(cfg, p, run)
    const number = type?.numberBy === 'banner' ? p.n : p.n - lastTop
    let pity: number | null = null
    let outcome: Outcome | null = null
    if (isTop && !p.free) {
      pity = p.n - lastTop
      lastTop = p.n
    }
    if (isTop && type?.rateUp != null) {
      if (featured.has(name)) {
        const sparked = type.spark != null && !p.free && (type.sparkAgain || !got.size) && p.n - lastFeatured >= type.spark
        if (sparked || p.spark != null) outcome = 'spark'
        else outcome = claimed || guaranteed || type.rateUp >= 1 || focusAt(type, got.size, p.n - 1) === 0 ? 'guaranteed' : 'win'
        // One given or bought says nothing about the odds.
        if (!claimed && p.spark == null) {
          got.add(name)
          lastFeatured = p.n
          guaranteed = false
        }
      } else if (p.spark == null) {
        outcome = standard && !standard.has(name) ? 'lostLimited' : 'lost'
        if (type.guarantee) guaranteed = true
      }
    }
    rows.push({ pull: p, run, number, top: isTop, pity, outcome, featuredMinor: !isTop && minor.has(name) })
  }
  return { rows, end: { pity: Math.max(0, run.pulls - lastTop), guaranteed } }
}

/**
 * Dupes count in the order things were pulled: by date (a pull's own, else its banner's start),
 * so a standard-banner pull lands between the limited runs around it. On the same day, by when
 * they were logged, but never against the pull order within a banner: slots can be filled in
 * any order, so a pull counts as logged no later than the ones after it.
 */
function inPullOrder<T extends Pick<PullRow, 'pull' | 'run'>>(rows: T[]): T[] {
  const chain = rows.map((r) => ({ r, p: r.pull, d: r.pull.date ?? r.run.startDate, at: r.pull.createdAt }))
  const earliest = new Map<string, string>() // banner and day → earliest log time of the pulls after
  for (const x of [...chain].reverse()) {
    const key = `${x.p.bannerId}|${x.d}`
    const later = earliest.get(key)
    if (later !== undefined && later < x.at) x.at = later
    earliest.set(key, x.at)
  }
  // Sorting is stable, so full ties keep banner and pull order.
  chain.sort((a, b) => a.d.localeCompare(b.d) || a.at.localeCompare(b.at))
  return chain.map((x) => x.r)
}

/** Every logged pull of a game with its pity, outcome and dupe tag, oldest first. */
export function pullRows(cfg: PullConfig, runs: Banner[], pulls: Pull[], copies: Set<string> = copyNames(cfg)): PullRow[] {
  const byRun = new Map<string, Pull[]>()
  for (const p of pulls) byRun.set(p.bannerId, [...(byRun.get(p.bannerId) ?? []), p])
  const rows: Omit<PullRow, 'dupe'>[] = []
  for (const run of sortRuns(runs)) rows.push(...walkRun(cfg, run, sortPulls(byRun.get(run.id) ?? [])).rows)
  const tags = dupeTags(
    cfg,
    inPullOrder(rows).map((r) => r.pull),
    copies,
  )
  return rows.map((r) => ({ ...r, dupe: tags.get(r.pull.id)! }))
}

/** Pity and guarantee at the end of a run (what the next run of its group starts with, if pity carries). */
export function runEnd(cfg: PullConfig, run: Banner, pulls: Pull[]): PityState {
  return walkRun(
    cfg,
    run,
    sortPulls(pulls.filter((p) => p.bannerId === run.id)),
  ).end
}

/**
 * Where each pity group stands now: the end of its latest run. Groups whose pity doesn't carry
 * over start the next banner at 0 (guarantee still carries if the game has one).
 */
export function currentPity(cfg: PullConfig, runs: Banner[], pulls: Pull[]): Map<string, PityState> {
  const out = new Map<string, PityState>()
  for (const run of inPulledOrder(runs, pulls)) {
    const end = runEnd(cfg, run, pulls)
    const carries = bannerType(cfg, run.type)?.carries ?? true
    out.set(pityGroup(cfg, run.type), carries ? end : { pity: 0, guaranteed: end.guaranteed })
  }
  return out
}

/** A later run whose stored start no longer matches where the run before it ended. */
export interface StartFix {
  run: Banner
  startPity: number
  startGuaranteed: boolean
}

/**
 * After a change to a run (pulls added to an older banner, its count or start edited), the
 * starts the later runs of its pity group should have, in order: each starts where the one
 * before it ends (with the corrected start). Stops at the first run that already lines up, so a
 * start the user set differently further on is left alone. Pull numbers are
 * counted per run, so they never move; the pity of later top-rarity pulls follows the start.
 */
export function laterStartFixes(cfg: PullConfig, runs: Banner[], pulls: Pull[], runId: string): StartFix[] {
  const changed = runs.find((r) => r.id === runId)
  if (!changed) return []
  const group = pityGroup(cfg, changed.type)
  const chain = inPulledOrder(runs.filter((r) => pityGroup(cfg, r.type) === group), pulls)
  const out: StartFix[] = []
  let prev = changed
  for (const next of chain.slice(chain.findIndex((r) => r.id === runId) + 1)) {
    // Pulled on again after the next one was started: that one's start was right when it began.
    const began = firstDay(next, pulls)
    const before = prev.id
    if (pulls.some((p) => p.bannerId === before && p.date && p.date >= began && p.createdAt > next.createdAt)) break
    const end = runEnd(cfg, prev, pulls)
    const carries = bannerType(cfg, prev.type)?.carries ?? true
    const startPity = carries ? end.pity : 0
    const startGuaranteed = end.guaranteed
    // Already lines up: the change stops here, and anything later is left as the user has it.
    if (next.startPity === startPity && next.startGuaranteed === startGuaranteed) break
    out.push({ run: next, startPity, startGuaranteed })
    prev = { ...next, startPity, startGuaranteed }
  }
  return out
}

/** What a new run of this banner type starts with. */
export function startFor(cfg: PullConfig, typeId: string, runs: Banner[], pulls: Pull[]): PityState {
  const sameGroup = runs.filter((r) => pityGroup(cfg, r.type) === pityGroup(cfg, typeId))
  return currentPity(cfg, sameGroup, pulls).get(pityGroup(cfg, typeId)) ?? { pity: 0, guaranteed: false }
}

/** Items whose level the history knows (C0, R3…), by lower-case name: the level of the latest copy. */
export function knownLevels(rows: PullRow[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of inPullOrder(rows.filter((x) => !x.filler))) {
    const name = r.pull.name.toLowerCase()
    if (r.dupe.level == null) out.delete(name)
    else out.set(name, r.dupe.level)
  }
  return out
}

/**
 * Lower-case names of the items at their highest level by the end of the history (C6, R5…),
 * plus the ones the user confirmed. Items whose copies are tracked never count as maxed.
 */
export function maxedNames(cfg: PullConfig, rows: PullRow[], copies: Set<string>, confirmed: string[] = []): Set<string> {
  const top = new Map<string, number>()
  for (const r of rows) {
    if (r.filler || r.dupe.level == null) continue
    const name = r.pull.name.toLowerCase()
    top.set(`${r.pull.kind}|${name}`, Math.max(top.get(`${r.pull.kind}|${name}`) ?? -Infinity, r.dupe.level))
  }
  const out = new Set(confirmed.map((n) => n.toLowerCase()))
  for (const [key, level] of top) {
    const [kind, name] = key.split('|') as [PullKind, string]
    if (level >= kindInfo(cfg, kind).dupe.max) out.add(name)
  }
  for (const n of copies) out.delete(n)
  return out
}

// ---- Display filters ----

export interface PullFilters {
  /** Hide pulls below this rarity. */
  minRarity: number
  /** Names hidden by the user (e.g. a useless 4★ weapon); top-rarity pulls are never hidden by name. */
  hiddenNames: string[]
  /** Hide lower-rarity dupes past the highest level (e.g. C6+ 4★s). */
  hidePastMax: boolean
  /** Search text: matches the name, the banner name or the dupe tag. */
  search: string
  /** How a name is shown, when not as stored (titles), so searching finds that too. */
  shown?: (name: string) => string
  /** Only these kinds (empty = all). */
  kinds?: PullKind[]
}

/** Whether a pull row shows with these filters. Featured 4★s are kept like any other. */
export function pullVisible(row: PullRow, f: PullFilters): boolean {
  const p = row.pull
  if (f.kinds?.length && !f.kinds.includes(p.kind)) return false
  if (!row.top) {
    if (p.rarity < f.minRarity) return false
    const name = p.name.toLowerCase()
    if (f.hiddenNames.some((h) => h.toLowerCase() === name)) return false
    if (f.hidePastMax && row.dupe.pastMax) return false
  }
  const q = f.search.trim().toLowerCase()
  const tag = `${row.dupe.copy ? `x${row.dupe.copy} ` : ''}${row.dupe.label ?? ''}`.toLowerCase()
  const names = [p.name, row.run.name].flatMap((n) => (f.shown ? [n, f.shown(n)] : [n]))
  if (q && !names.some((n) => n.toLowerCase().includes(q)) && !tag.includes(q)) {
    return false
  }
  return true
}

// ---- Stats ----

export interface BannerTypeStats {
  type: string
  runs: number
  /** Counted pulls (free pulls not included). */
  pulls: number
  top: number
  featured: number
  /** Rate-ups won by chance. */
  wins: number
  /** Featured because the last one was lost. */
  guaranteed: number
  /** Rate-up chances lost (lost + lostLimited). */
  losses: number
  lostLimited: number
  sparks: number
  /** Rate-ups actually decided by chance (wins + losses, not guarantees or sparks). */
  rateUpTries: number
  /** Pulls per featured unit (null if none). */
  pullsPerFeatured: number | null
  /** Average pity of top-rarity pulls. */
  avgPity: number | null
}

export function bannerStats(cfg: PullConfig, runs: Banner[], rows: PullRow[]): BannerTypeStats[] {
  return cfg.bannerTypes
    .filter((t) => !t.outside)
    .map((t) => {
      const myRuns = runs.filter((r) => r.type === t.id)
      const mine = rows.filter((r) => r.run.type === t.id && r.top)
      const pulls = myRuns.reduce((s, r) => s + r.pulls, 0)
      const featured = mine.filter((r) => r.outcome === 'win' || r.outcome === 'guaranteed' || r.outcome === 'spark').length
      const lost = mine.filter((r) => r.outcome === 'lost').length
      const lostLimited = mine.filter((r) => r.outcome === 'lostLimited').length
      const wins = mine.filter((r) => r.outcome === 'win').length
      const pities = mine.map((r) => r.pity).filter((x): x is number => x != null)
      return {
        type: t.id,
        runs: myRuns.length,
        pulls,
        top: mine.length,
        featured,
        wins,
        guaranteed: mine.filter((r) => r.outcome === 'guaranteed').length,
        losses: lost + lostLimited,
        lostLimited,
        sparks: mine.filter((r) => r.outcome === 'spark').length,
        rateUpTries: wins + lost + lostLimited,
        pullsPerFeatured: featured ? pulls / featured : null,
        avgPity: pities.length ? pities.reduce((s, x) => s + x, 0) / pities.length : null,
      }
    })
    .filter((s) => s.runs > 0)
}
