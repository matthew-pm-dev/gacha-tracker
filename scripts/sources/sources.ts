// Whether a site we get data from looks gone for good, not just down for a moment.

/** This many days without an answer, and it probably won't be back. */
export const GONE_AFTER = 7

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

/**
 * What to remember and whether to warn. `remembered`: the last day it worked, or anything else if that isn't known:
 * then the days count from today, so a lost memory only makes the warning later.
 */
export function judge(works: boolean, remembered: string, today: string): { lastGood: string; days: number; gone: boolean } {
  const known = /^\d{4}-\d{2}-\d{2}$/.test(remembered) && remembered <= today
  const lastGood = works || !known ? today : remembered
  const days = daysBetween(lastGood, today)
  return { lastGood, days, gone: !works && days >= GONE_AFTER }
}

/** What Nanoka has to answer to count as working: the versions, and a list of agents. A page that took over its address doesn't. */
export function looksRight(manifest: unknown, agents: unknown): boolean {
  const live = (manifest as { zzz?: { live?: unknown } } | null)?.zzz?.live
  return typeof live === 'string' && !!agents && typeof agents === 'object' && Object.values(agents).some((a) => typeof (a as { en?: unknown } | null)?.en === 'string')
}
