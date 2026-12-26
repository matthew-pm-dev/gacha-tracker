import type { PullData } from '../games/pulldata'
import type { PullConfig } from '../games/types'
import { kindInfo } from './pulls'

// How names are shown. The data keeps the plain names: dupes and wins are matched on them.

/** A unit's name, or a banner's ("A & B"), with titles added (see PullConfig.displayNames). */
export function shownName(cfg: PullConfig, name: string): string {
  if (!cfg.displayNames) return name
  return name
    .split(' & ')
    .map((n) => cfg.displayNames![n] ?? n)
    .join(' & ')
}

const plain = (s: string) => s.replace(/’/g, "'").toLowerCase()

/**
 * Whose weapons a banner features: "Danica's weapon", "Acheron's & Aventurine's Light Cones", in the
 * order they're featured. If some aren't known, each known one is named with its weapon. Empty when
 * none is (or the banner features no weapons).
 */
export function ownersText(cfg: PullConfig, data: PullData | null | undefined, featured: string[], short = false): string {
  if (!data?.owners) return ''
  const owners = new Map(Object.entries(data.owners).map(([weapon, who]) => [plain(weapon), who]))
  const known = featured.flatMap((weapon) => {
    const who = owners.get(plain(weapon))
    return who ? [{ weapon, who: short ? shownName(cfg, who) : `${shownName(cfg, who)}'s` }] : []
  })
  if (!known.length) return ''
  if (known.length < featured.length) return known.map((k) => `${k.weapon}: ${k.who}`).join(', ')
  if (short) return [...new Set(known.map((k) => k.who))].join(' & ')
  // "Weapon" reads as a plain word; "Light Cone" and "W-Engine" are the games' own terms.
  const kind = kindInfo(cfg, 'weapon').name.replace('Weapon', 'weapon')
  return `${[...new Set(known.map((k) => k.who))].join(' & ')} ${kind}${known.length > 1 ? 's' : ''}`
}
