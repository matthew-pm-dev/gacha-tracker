// Beta mode: for players with a beta account next to their live one. What they save for it is tagged, can be switched off,
// and goes all at once when the beta is over.
import type { GearPiece, Loadout, RosterEntry } from '../db/types'
import type { CustomSet } from './customsets'
import type { Team } from './teams'

/** The name of a live build's copy for the beta. */
export function betaName(name: string, taken: string[]): string {
  const base = `${name} (beta)`
  for (let n = 1; ; n++) {
    const next = n === 1 ? base : `${base.slice(0, -1)} ${n})`
    if (!taken.includes(next)) return next
  }
}

/**
 * The artifacts to list for tagging by hand, newest first. Live ones only from after beta mode was first turned on
 * (`since`), because those may have been saved without it by accident. Older ones would be hundreds that don't matter here.
 */
export const taggable = <T extends Pick<GearPiece, 'beta' | 'createdAt'>>(gear: T[], show: 'beta' | 'live' | 'all', since: string | null): T[] =>
  gear.filter((p) => (p.beta ? show !== 'live' : show !== 'beta' && !!since && p.createdAt >= since)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

export interface BetaData {
  gear: GearPiece[]
  builds: Loadout[]
  roster: RosterEntry[]
  sets: CustomSet[]
  teams: Team[]
}

/**
 * What deleting the beta data takes away. `emptied`: live builds that lose artifacts, because the player tagged those by
 * hand. A tagged set stays while a live build has artifacts of it that aren't tagged, and a character while they have a live build or are in a live team.
 */
export function betaPlan({ gear, builds, roster, sets, teams }: BetaData) {
  const pieces = gear.filter((p) => p.beta)
  const gone = new Set(pieces.map((p) => p.id))
  const live = builds.filter((l) => !l.beta)
  const kept = new Set(live.flatMap((l) => Object.values(l.pieces)))
  return {
    pieces,
    builds: builds.filter((l) => l.beta),
    sets: sets.filter((s) => s.beta && !gear.some((p) => p.set === s.name && !p.beta && kept.has(p.id))),
    characters: roster.filter((r) => r.beta && !live.some((l) => l.character === r.character) && !teams.some((t) => !t.beta && t.members.includes(r.character))),
    teams: teams.filter((t) => t.beta),
    emptied: live.filter((l) => Object.values(l.pieces).some((id) => gone.has(id))),
  }
}
