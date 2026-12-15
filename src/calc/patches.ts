import { addDays } from '../lib/dates'

export type VersionList = [version: string, start: string][]

/** Versions normally run 6 weeks; past this many days after the last known start we stop guessing. */
const MAX_VERSION_DAYS = 63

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

/** Sort key for a version label: its position in the list, or -1 when unknown. */
export function versionIndex(versions: VersionList | undefined, version: string): number {
  return versions?.findIndex((v) => v[0] === version) ?? -1
}
