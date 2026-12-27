import { addDays, daysBetween } from '../lib/dates'

export type VersionList = [version: string, start: string][]

/** Versions normally run 6 weeks; past this many days after the last known start we stop guessing. */
export const MAX_VERSION_DAYS = 63

/**
 * The game version live on a date, from the version list (oldest first).
 * Null when the date is before the list starts, or so long after the last known
 * version that a newer one has probably launched and isn't in the list yet.
 */
export function patchOn(versions: VersionList | undefined, date: string): string | null {
  if (!versions?.length) return null
  let found: [string, string] | null = null
  for (const v of versions) if (v[1] <= date) found = v
  if (!found) return null
  if (found === versions.at(-1) && addDays(found[1], MAX_VERSION_DAYS) <= date) return null
  return found[0]
}

/**
 * When the next version goes live: from the list if it's in there, else an estimate, going by how long
 * the last few versions ran. Null without a list, or when the estimate has already passed.
 */
export function nextPatch(versions: VersionList | undefined, today: string): { date: string; estimated: boolean } | null {
  const known = versions?.find((v) => v[1] > today)
  if (known) return { date: known[1], estimated: false }
  const starts = (versions ?? []).slice(-5).map((v) => v[1])
  const lengths = starts.slice(1).map((d, i) => daysBetween(starts[i], d)).sort((a, b) => a - b)
  if (!lengths.length) return null
  const date = addDays(starts.at(-1)!, lengths[Math.floor(lengths.length / 2)])
  return date > today ? { date, estimated: true } : null
}

/** Sort key for a version label: its position in the list, or -1 when unknown. */
export function versionIndex(versions: VersionList | undefined, version: string): number {
  return versions?.findIndex((v) => v[0] === version) ?? -1
}

/** Sort order for patches, newest first: by position in the game's version list, else by number (3.10 > 3.9). */
export function comparePatch(versions: VersionList | undefined, a: string, b: string): number {
  const ia = versionIndex(versions, a)
  const ib = versionIndex(versions, b)
  if (ia >= 0 && ib >= 0) return ib - ia
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pb[i] ?? 0) - (pa[i] ?? 0)
    if (d) return Number.isNaN(d) ? b.localeCompare(a) : d
  }
  return 0
}
