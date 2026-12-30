// Teams on the Loadouts tab: characters played together, to go from one to the next while equipping. Only a shortcut to
// their pages: a team has no builds of its own.

export interface Team {
  id: string
  name: string
  /** Names, in the order they were picked. */
  members: string[]
  /** The element of members who can change theirs. */
  elements?: Record<string, string>
  /** Which of the two columns it's in (from 0). Missing on teams saved before columns were separate. */
  column?: number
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

/** Teams are shown in two columns that have nothing to do with each other, so they stay where the player put them when others come or go. */
const COLUMNS = 2

/** The teams by column, each with its column filled in: the first column's, then the second's. Teams saved before that keep the place they had, when rows were filled left to right. */
export function inColumns(teams: Team[]): Team[] {
  const placed = teams.map((t, i) => (t.column === undefined ? { ...t, column: i % COLUMNS } : t))
  return columnsOf(placed).flat()
}

/** One list per column, also for an empty one. For teams from `inColumns`. */
export const columnsOf = (teams: Team[]): Team[][] => Array.from({ length: COLUMNS }, (_, c) => teams.filter((t) => t.column === c))

/** Where a new team goes: the column with the fewest teams, or the first of those. */
export function shorterColumn(teams: Team[]): number {
  const counts = columnsOf(teams).map((c) => c.length)
  return counts.indexOf(Math.min(...counts))
}

/** Saves a team in its old place, or first in its column when it's new: those are likely the ones played most. */
export const putTeam = (teams: Team[], team: Team): Team[] => (teams.some((t) => t.id === team.id) ? teams.map((t) => (t.id === team.id ? team : t)) : inColumns([team, ...teams]))

/** Sets the element someone has in one team. */
export const setMemberElement = (teams: Team[], id: string, name: string, element: string): Team[] => teams.map((t) => (t.id === id ? { ...t, elements: { ...t.elements, [name]: element } } : t))

/** Puts the teams in these columns, in this order. Ones they don't name come last in their own. */
export function arrangeTeams(teams: Team[], columns: string[][]): Team[] {
  const named = columns.flatMap((ids, column) => ids.flatMap((id) => teams.filter((t) => t.id === id).map((t) => ({ ...t, column }))))
  return inColumns([...named, ...teams.filter((t) => !named.some((n) => n.id === t.id))])
}

/** Moves a card to a place in a column (of ids). It slides in there, and only those below make room; in the column it left, they close up. */
export const moveToColumn = (columns: string[][], id: string, column: number, index: number): string[][] =>
  columns.map((c, i) => {
    const rest = c.filter((x) => x !== id)
    return i === column ? [...rest.slice(0, index), id, ...rest.slice(index)] : rest
  })

/** The same with the columns below each other, as on phones: to place `at` in that one list, joining this column. */
export function moveInStack(columns: string[][], id: string, column: number, at: number): string[][] {
  const above = columns.slice(0, column).flat().filter((x) => x !== id).length
  return moveToColumn(columns, id, column, at - above)
}

/** Puts a deleted team back where it was. */
export const restoreTeam = (teams: Team[], team: Team, at: number): Team[] => (teams.some((t) => t.id === team.id) ? teams : [...teams.slice(0, at), team, ...teams.slice(at)])

/** Teams of a backup that aren't there yet. */
export const addTeams = (teams: Team[], more: Team[]): Team[] => inColumns([...inColumns(teams), ...inColumns(more).filter((m) => !teams.some((t) => t.id === m.id))])
