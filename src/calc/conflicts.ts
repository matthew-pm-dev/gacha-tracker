// Artifacts two characters would need at once: shared inside a team, or just put on someone else.
import type { Loadout } from '../db/types'
import type { Team } from './teams'

type Build = Pick<Loadout, 'id' | 'character' | 'element' | 'pieces'>

/** Attaches a build to a team, or takes it off again. */
export const toggleTeamBuild = (teams: Team[], team: string, build: string): Team[] =>
  teams.map((t) => {
    if (t.id !== team) return t
    const had = t.builds ?? []
    return { ...t, builds: had.includes(build) ? had.filter((b) => b !== build) : [...had, build] }
  })

/** A live build was changed in beta mode, which makes a copy: beta teams use that instead, live ones as well. */
export const copyInTeams = (teams: Team[], from: string, to: string): Team[] =>
  teams.map((t) => (t.builds?.includes(from) ? { ...t, builds: t.builds.flatMap((b) => (b !== from ? [b] : t.beta ? [to] : [from, to])) } : t))

/** The builds someone can be wearing in a team: the attached ones, or all of theirs when none is. For who can change their element, only those of the one they have there. */
export function teamBuilds<T extends Build>(team: Team, name: string, builds: T[]): T[] {
  const element = team.elements?.[name]
  const own = builds.filter((b) => b.character === name && (!element || b.element === element))
  const attached = own.filter((b) => team.builds?.includes(b.id))
  return attached.length ? attached : own
}

/** Who else in the team needs a build's artifacts, by artifact. Nobody when the team's warnings are off, or when the build isn't one of those used in the team. */
export function sharedInTeam(team: Team, build: Build, builds: Build[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  if (team.quiet || !teamBuilds(team, build.character, builds).some((b) => b.id === build.id)) return out
  for (const name of team.members) {
    if (name === build.character) continue
    const theirs = new Set(teamBuilds(team, name, builds).flatMap((b) => Object.values(b.pieces)))
    for (const id of Object.values(build.pieces)) if (theirs.has(id)) out.set(id, [...(out.get(id) ?? []), name])
  }
  return out
}

/** Attached builds first. Otherwise the order stays. */
export const attachedFirst = <T extends { id: string }>(builds: T[], attached: string[] = []): T[] => [...builds.filter((b) => attached.includes(b.id)), ...builds.filter((b) => !attached.includes(b.id))]

/** Saves an order made while attached builds were on top (`shown`), without losing where they are among the others otherwise (`before`): both kinds keep their places, in their new order. */
export function orderWithout(before: string[], shown: string[], attached: string[] = []): string[] {
  const first = shown.filter((id) => attached.includes(id))
  const rest = shown.filter((id) => !attached.includes(id))
  return before.map((id) => (attached.includes(id) ? first : rest).shift() ?? id)
}

/** An artifact that was seen being worn while equipping. */
export interface Worn {
  piece: string
  slot: string
  by: string
  /** ISO time. */
  at: string
  /** On the beta account, which has artifacts of its own. */
  beta?: boolean
}

/** How long it can be remembered at most, in hours. Older ones are cleared out. */
export const WORN_HOURS = [1, 3, 6, 12, 24]
const isRecent = (w: Worn, hours: number, now: number) => now - Date.parse(w.at) < hours * 3_600_000

/** Remembers who wears an artifact. Whoever had it lost it, and what they had in that slot is free. */
export const addWorn = (list: Worn[], worn: Worn): Worn[] => [
  ...list.filter((w) => isRecent(w, Math.max(...WORN_HOURS), Date.parse(worn.at)) && (!w.beta !== !worn.beta || (w.piece !== worn.piece && (w.by !== worn.by || w.slot !== worn.slot)))),
  worn,
]

/** Who these artifacts were just put on, other than the character who gets them now. `hours`: how long that counts, 0 for never. `beta`: which account is played. */
export function justWorn(list: Worn[], pieces: string[], character: string, { hours, now, beta = false }: { hours: number; now: number; beta?: boolean }): Map<string, string> {
  return new Map(list.filter((w) => !w.beta === !beta && w.by !== character && pieces.includes(w.piece) && isRecent(w, hours, now)).map((w) => [w.piece, w.by]))
}
