// Pull bank: turns the currencies a player holds into pulls. Amounts are typed in by
// the user (most currency is earned in game, so purchases aren't added automatically).

/** A currency or item the player holds, shown as one editable row. */
export interface BankCurrency {
  id: string
  name: string
  /** Remind the user to keep at least this many (e.g. HI3 Dorm Supply Cards for spend events). */
  keepAtLeast?: number
  keepNote?: string
}

/** How a held currency counts toward one kind of pull. */
export interface PullSource {
  /** BankCurrency id. */
  id: string
  /** Worth of one unit in the group's unit currency (e.g. 1 Fate = 160 Primogems). */
  value: number
  /**
   * Converted on its own, without mixing its remainder with the pooled currencies
   * (e.g. Starglitter: 4 Starglitter + 32 Primogems is not a pull).
   */
  separate?: boolean
  /**
   * Counts only toward the "maximum": currency that can go to more than one kind of pull
   * (Endfield Origeometry, HI3 Crystals) or that players often keep (Originite Prime).
   */
  extra?: boolean
}

/** One kind of pull (e.g. limited character pulls). */
export interface PullGroup {
  id: string
  name: string
  /** Currency the cost is counted in (e.g. "Primogems"). */
  unit: string
  /** Cost of one pull in the unit currency. */
  cost: number
  sources: PullSource[]
}

export interface BankConfig {
  currencies: BankCurrency[]
  groups: PullGroup[]
  /** Shown under the pulls when any group has extra sources: why the maximum isn't all guaranteed. */
  extraNote?: string
  /** What the extra comes from, for the colour legend (e.g. "from Origeometry"). */
  extraLabel?: string
  /**
   * The convertible currency is the main source of pulls and the held items are the
   * occasional extras (HI3: Crystals are what players pull with; supply cards come from
   * login rewards and bundles). Summaries then lead with the converted pulls.
   */
  extraIsMain?: boolean
  /**
   * Optional overall total in one currency (HI3: Crystals including cards), shown next to
   * the `row` currency as "= {total} {label}".
   */
  total?: { row: string; label: string; values: Record<string, number> }
  /**
   * Pulls the player will have by the next banner but can't hold yet (Endfield: the next
   * banner's 10-pull bundle, the HH Dossier). Each is a yes/no the user ticks; ticked ones
   * are added to the group's pulls.
   */
  planned?: PlannedPulls[]
}

export interface PlannedPulls {
  id: string
  /** PullGroup id the pulls go to. */
  group: string
  /** BankCurrency id whose row it's listed under on the Pulls page. */
  after: string
  /** Pulls when ticked (yes/no items). */
  pulls: number
  label: string
  hint?: string
  /**
   * Instead of yes/no, a choice of how many (Endfield's 3-day login event: 2, 4 or 5).
   * The first choice is the default and always counts.
   */
  choices?: { pulls: number; label: string }[]
}

/** What the user picked: true/false for yes/no items, the number of pulls for choices. */
export type PlannedPicks = Record<string, boolean | number>

/** Pulls a planned item adds with the user's picks. */
export function plannedAmount(p: PlannedPulls, picks: PlannedPicks | undefined): number {
  const v = picks?.[p.id]
  if (p.choices) return typeof v === 'number' && p.choices.some((c) => c.pulls === v) ? v : p.choices[0].pulls
  return v === true ? p.pulls : 0
}

/** Planned pulls per group id. */
export function plannedPulls(config: BankConfig, picks: PlannedPicks | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of config.planned ?? []) {
    const n = plannedAmount(p, picks)
    if (n) out[p.group] = (out[p.group] ?? 0) + n
  }
  return out
}

export type BankAmounts = Record<string, number>

export interface GroupResult {
  group: PullGroup
  /** Unit currency from what's held, not counting extra sources. */
  rawUnits: number
  extraUnits: number
  rawPulls: number
  /** Pulls the extra sources add on top of rawPulls. */
  extraPulls: number
  maxPulls: number
}

/** Pulls a single row is worth on its own in a group (for the "= N pulls" next to it). */
export function rowPulls(group: PullGroup, id: string, amount: number): number | null {
  const s = group.sources.find((x) => x.id === id)
  return s ? Math.floor((amount * s.value) / group.cost) : null
}

export function groupPulls(group: PullGroup, amounts: BankAmounts): GroupResult {
  const amt = (id: string) => Math.max(0, amounts[id] ?? 0)
  let pooledRaw = 0
  let pooledExtra = 0
  let separateRaw = 0
  let separateExtra = 0
  let rawUnits = 0
  let extraUnits = 0
  for (const s of group.sources) {
    const units = amt(s.id) * s.value
    if (s.extra) extraUnits += units
    else rawUnits += units
    if (s.separate) {
      const pulls = Math.floor(units / group.cost)
      if (s.extra) separateExtra += pulls
      else separateRaw += pulls
    } else if (s.extra) pooledExtra += units
    else pooledRaw += units
  }
  const rawPulls = Math.floor(pooledRaw / group.cost) + separateRaw
  const maxPulls = Math.floor((pooledRaw + pooledExtra) / group.cost) + separateRaw + separateExtra
  return { group, rawUnits, extraUnits, rawPulls, extraPulls: maxPulls - rawPulls, maxPulls }
}

export function bankTotal(config: BankConfig, amounts: BankAmounts): number | null {
  if (!config.total) return null
  return Object.entries(config.total.values).reduce((sum, [id, v]) => sum + Math.max(0, amounts[id] ?? 0) * v, 0)
}
