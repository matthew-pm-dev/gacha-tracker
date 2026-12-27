/** One recruitable operator: name, stars, and every tag they have (class and position included). */
export type RecruitOperator = [name: string, stars: number, tags: string[]]

/** What the updater saves (scripts/recruit/update.ts). */
export interface RecruitData {
  /** Every tag the game can show. */
  tags: string[]
  operators: RecruitOperator[]
}

/** The saved file. */
export interface RecruitFile extends RecruitData {
  /** When operators were last added or removed, by the source's date. */
  changed: string
}

export interface RecruitConfig extends RecruitData {
  /** Most tags that can be picked at once. */
  maxTags: number
  /** The timer the combos are worked out for, and the stars it can give without a special tag. */
  timer: { label: string; stars: [min: number, max: number] }
  /** Tags that give one rarity only. Of several, the first one counts. */
  only: { tag: string; stars: number }[]
  /** Worth pointing out from this many stars. */
  goodStars: number
  /** The timer that lets the robots (`robotStars`) come, and what else it can give. Any longer and they can't. */
  robotTimer: { label: string; stars: [min: number, max: number] }
  robotStars: number
}
