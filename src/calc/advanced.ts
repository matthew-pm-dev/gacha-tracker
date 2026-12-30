// What the Loadouts tab shows while "Advanced features" is off.
import type { GearPiece, Loadout, RosterEntry } from '../db/types'
import type { Team } from './teams'

/**
 * Without everything that only advanced features make: beta builds, teams and characters, also in live teams, and artifacts that are beta or not of
 * one of the game's sets (`sets`: their names). Those just leave their slot empty, and a live build with nothing else
 * goes too. It's only out of sight, but saving a build drops the ones it had: the app acts as if they didn't exist.
 */
export function withoutAdvanced<T extends { gear: GearPiece[]; builds: Loadout[]; roster: RosterEntry[]; teams: Team[] }>(all: T, sets: Set<string>): T {
  const gear = all.gear.filter((p) => !p.beta && sets.has(p.set))
  const shown = new Set(gear.map((p) => p.id))
  const builds = all.builds.filter((l) => {
    const ids = Object.values(l.pieces)
    return !l.beta && (!ids.length || ids.some((id) => shown.has(id)))
  })
  const roster = all.roster.filter((r) => !r.beta || builds.some((l) => l.character === r.character))
  const gone = new Set(all.roster.filter((r) => !roster.includes(r)).map((r) => r.character))
  const teams = all.teams.flatMap((t) => {
    if (t.beta) return []
    if (!t.members.some((m) => gone.has(m))) return [t]
    const members = t.members.filter((m) => !gone.has(m))
    return members.length ? [{ ...t, members }] : []
  })
  return { ...all, gear, builds, roster, teams }
}
