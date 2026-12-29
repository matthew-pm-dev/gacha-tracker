// Teams on the Loadouts tab: characters played together, to go from one to the next while equipping. Only a shortcut to
// their pages: a team has no builds of its own.

export interface Team {
  id: string
  name: string
  /** Names, in the order they were picked. */
  members: string[]
  /** The element of members who can change theirs. */
  elements?: Record<string, string>
}

/** The name to suggest: "Team 1", or the next number that's free. */
export function newTeamName(teams: Team[]): string {
  for (let n = 1; ; n++) if (!teams.some((t) => t.name === `Team ${n}`)) return `Team ${n}`
}

/** Takes someone in or out. A full team stays as it is. */
export function toggleMember(members: string[], name: string, size: number): string[] {
  if (members.includes(name)) return members.filter((m) => m !== name)
  return members.length < size ? [...members, name] : members
}

/** Saves a team in its old place, or first when it's new: those are likely the ones played most. */
export const putTeam = (teams: Team[], team: Team): Team[] => (teams.some((t) => t.id === team.id) ? teams.map((t) => (t.id === team.id ? team : t)) : [team, ...teams])

/** Sets the element someone has in one team. */
export const setMemberElement = (teams: Team[], id: string, name: string, element: string): Team[] => teams.map((t) => (t.id === id ? { ...t, elements: { ...t.elements, [name]: element } } : t))

/** Puts the teams in this order. Ones it doesn't name come last. */
export function orderTeams(teams: Team[], ids: string[]): Team[] {
  const at = (t: Team) => (ids.includes(t.id) ? ids.indexOf(t.id) : ids.length)
  return [...teams].sort((a, b) => at(a) - at(b))
}

/** Puts a deleted team back where it was. */
export const restoreTeam = (teams: Team[], team: Team, at: number): Team[] => (teams.some((t) => t.id === team.id) ? teams : [...teams.slice(0, at), team, ...teams.slice(at)])

/** Teams of a backup that aren't there yet. */
export const addTeams = (teams: Team[], more: Team[]): Team[] => [...teams, ...more.filter((m) => !teams.some((t) => t.id === m.id))]
