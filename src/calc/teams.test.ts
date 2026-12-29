import { expect, it } from 'vitest'
import { addTeams, newTeamName, orderTeams, putTeam, restoreTeam, setMemberElement, toggleMember, type Team } from './teams'

const team = (id: string, name = id, members = ['Amber']): Team => ({ id, name, members })

it('suggests the first free name', () => {
  expect(newTeamName([])).toBe('Team 1')
  expect(newTeamName([team('a', 'Team 1'), team('b', 'Team 3'), team('c', 'Freeze')])).toBe('Team 2')
})

it('takes members in and out, up to a full team', () => {
  expect(toggleMember(['Amber'], 'Lisa', 4)).toEqual(['Amber', 'Lisa'])
  expect(toggleMember(['Amber', 'Lisa'], 'Amber', 4)).toEqual(['Lisa'])
  expect(toggleMember(['a', 'b', 'c', 'd'], 'e', 4)).toEqual(['a', 'b', 'c', 'd'])
})

it('keeps a team in its place when it changes, or is deleted and put back', () => {
  const teams = [team('a'), team('b'), team('c')]
  expect(putTeam(teams, team('b', 'New')).map((t) => t.name)).toEqual(['a', 'New', 'c'])
  expect(putTeam(teams, team('d')).map((t) => t.id)).toEqual(['d', 'a', 'b', 'c'])
  expect(restoreTeam([teams[0], teams[2]], teams[1], 1)).toEqual(teams)
  expect(restoreTeam(teams, teams[1], 1)).toEqual(teams)
})

it('puts teams in another order without losing any', () => {
  expect(orderTeams([team('a'), team('b'), team('c'), team('d')], ['c', 'a', 'gone', 'b']).map((t) => t.id)).toEqual(['c', 'a', 'b', 'd'])
})

it('sets an element for one team only', () => {
  const teams = setMemberElement([{ ...team('a'), elements: { Traveler: 'Geo', Other: 'Pyro' } }, team('b')], 'a', 'Traveler', 'Cryo')
  expect(teams.map((t) => t.elements)).toEqual([{ Traveler: 'Cryo', Other: 'Pyro' }, undefined])
})

it('adds only teams that are not there yet', () => {
  expect(addTeams([team('a', 'Mine')], [team('a', 'Theirs'), team('b')]).map((t) => t.name)).toEqual(['Mine', 'b'])
})
