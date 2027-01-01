/** What a pull gives. HI3 also has stigmata and AstralOps (ELFs in part 1). */
export type PullKind = 'character' | 'weapon' | 'stigmata' | 'astralop'

/**
 * How sure an end date is, when it isn't announced as a date. 'estimate': worked out (e.g. "until the
 * version update"). 'unknown': still running, with no way to tell yet (the end is '').
 */
export type EndNote = 'estimate' | 'unknown'

/** The moments a banner opens and closes on America's server ("2027-01-01T17:00:00Z"); '' where only the day is known. */
export type BannerTimes = [opens: string, closes: string]

/**
 * One banner as the game ran it: [type, start, end, featured, featured lower rarity, banner name, end date note, times].
 * Dates YYYY-MM-DD (end may be ''). Saved pulls are matched by the start date, so that stays; the times only say
 * whether it's running. A patch's first banners open the evening before their start date in America.
 */
export type DataBanner = [type: string, start: string, end: string, featured: string[], featuredMinor: string[], name: string, endNote?: EndNote | '', times?: BannerTimes]

/** Built-in pull data for a game (public game info): banners, items, the standard pool and filler items. */
export interface PullData {
  banners: DataBanner[]
  /** Item names by kind, then rarity. */
  items: Partial<Record<PullKind, Record<number, string[]>>>
  /** Top-rarity items in the standard pool (what a lost 50/50 gives). */
  standard: Partial<Record<PullKind, string[]>>
  /**
   * Top-rarity items a lost 50/50 can also give, but the standard banner can't, by the first day they
   * could (ZZZ lets players put some past limiteds in that pool).
   */
  lossOnly?: Record<string, string>
  /**
   * Lowest-rarity items by kind, used to fill unlogged pulls on display (never saved). A banner
   * uses its own kind's list, else the other one, else a plain "4★ Operator" style label.
   */
  filler: Partial<Record<PullKind, string[]>>
  /**
   * Second-rarity items any banner can give at random, by the first day they could ('' = from the
   * start of the lists). Items that only ever come as a rate-up aren't in it. The same for every
   * banner type. Absent: not known, so any second-rarity item goes.
   */
  midPool?: Record<string, string[]>
  /** In place of midPool, for games whose banner types draw from different pools (BannerType.pool): as they are today. */
  midPools?: Record<string, string[]>
  /** The top-rarity items in those pools (Arknights). */
  topPools?: Record<string, string[]>
  /** Other top-rarity items worth offering on one banner, by "type|first day" (Arknights: older limited operators). */
  also?: Record<string, string[]>
  /** Older units in a banner's spark shop, by "type|first day", then cost. The rate-ups are sold too (BannerType.shop). */
  shops?: Record<string, Record<number, string[]>>
  /** Second-rarity items only the standard banner gives, on top of midPool. */
  midStandard?: string[]
  /** The character each featured weapon is the signature weapon of. Missing: not known. */
  owners?: Record<string, string>
}
