import { describe, expect, it } from 'vitest'
import { addTeams, arrangeOnTop, arrangeTeams, betaOnTop, columnsOf, inColumns, moveInStack, moveToColumn, newTeamName, putTeam, restoreTeam, setMemberElement, shorterColumn, teamToSave, toggleMember, type Team } from './teams'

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
  expect(restoreTeam([teams[0], teams[2]], teams[1], 1)).toEqual(teams)
  expect(restoreTeam(teams, teams[1], 1)).toEqual(teams)
})

describe('columns', () => {
  const ids = (teams: Team[]) => columnsOf(teams).map((c) => c.map((t) => t.id).join(''))
  const five = inColumns([...'12345'].map((id) => team(id)))
  it('keeps the places teams had before columns were separate', () => {
    expect(ids(five)).toEqual(['135', '24'])
    expect(inColumns(five)).toEqual(five)
  })
  it('moves no team sideways when others are deleted', () => {
    expect(ids(inColumns(five.filter((t) => t.id !== '1')))).toEqual(['35', '24'])
    expect(ids(inColumns(five.filter((t) => t.column === 1)))).toEqual(['', '24'])
  })
  it('puts a new team on top of the shorter column', () => {
    const six = putTeam(five, { ...team('6'), column: shorterColumn(five) })
    expect(ids(six)).toEqual(['135', '624'])
    expect(ids(putTeam(six, { ...team('7'), column: shorterColumn(six) }))).toEqual(['7135', '624'])
    expect(shorterColumn([])).toBe(0)
  })
  it('puts a deleted team back in its column', () => {
    const at = five.findIndex((t) => t.id === '2')
    expect(restoreTeam(five.filter((t) => t.id !== '2'), five[at], at)).toEqual(five)
  })
  it('arranges teams without losing any', () => {
    expect(ids(arrangeTeams(five, [['4', 'gone'], ['2', '1']]))).toEqual(['435', '21'])
    expect(ids(arrangeTeams(five, [[], ['1', '2', '3', '4', '5']]))).toEqual(['', '12345'])
  })
})

describe('moving a team', () => {
  // 1 2 / 3 4 / 5 6 / 7 8
  const grid = [[...'1357'], [...'2468']]
  const move = (id: string, column: number, index: number, columns = grid) => moveToColumn(columns, id, column, index).map((c) => c.join(''))
  it('slides in where it is dropped, also straight to the side', () => {
    expect(move('3', 1, 1)).toEqual(['157', '23468'])
    expect(move('8', 0, 3)).toEqual(['13587', '246'])
    expect(move('5', 0, 0)).toEqual(['5137', '2468'])
    expect(move('1', 0, 2)).toEqual(['3517', '2468'])
    expect(move('1', 1, 1)).toEqual(['357', '21468'])
    expect(move('6', 0, 0)).toEqual(['61357', '248'])
  })
  it('goes to the end of a shorter or empty column', () => {
    expect(move('1', 1, 4)).toEqual(['357', '24681'])
    expect(move('3', 1, 1, [['1', '3'], ['2']])).toEqual(['1', '23'])
    expect(move('1', 1, 0, [['1', '3'], []])).toEqual(['3', '1'])
  })
  it('moves through both as one list when they are below each other', () => {
    const stack = (id: string, column: number, at: number) => moveInStack([[...'12'], [...'34']], id, column, at).map((c) => c.join(''))
    expect(stack('1', 0, 1)).toEqual(['21', '34'])
    expect(stack('1', 1, 2)).toEqual(['2', '314'])
    expect(stack('4', 0, 0)).toEqual(['412', '3'])
    expect(stack('2', 1, 3)).toEqual(['1', '342'])
  })
})

describe('beta teams on top', () => {
  // Live 1 2 3 and beta a b in the first column, live 4 and beta c in the second.
  const at = (id: string, column: number) => ({ ...team(id), column, ...(/[a-z]/.test(id) && { beta: true }) })
  const saved = [...[...'1a23b'].map((id) => at(id, 0)), ...[...'4c'].map((id) => at(id, 1))]
  const ids = (teams: Team[]) => columnsOf(teams).map((c) => c.map((t) => t.id).join(''))
  const arrange = (...columns: string[]) => ids(arrangeOnTop(saved, columns.map((c) => [...c])))
  it('shows them first in their own column', () => {
    expect(ids(betaOnTop(saved))).toEqual(['ab123', 'c4'])
  })
  it('keeps their places when live teams move', () => {
    expect(arrange('ab123', 'c4')).toEqual(['1a23b', '4c'])
    expect(arrange('ab312', 'c4')).toEqual(['3a12b', '4c'])
    expect(arrange('ab13', 'c24')).toEqual(['1a3b', '2c4'])
  })
  it('trades their places when they move among each other', () => {
    expect(arrange('ba123', 'c4')).toEqual(['1b23a', '4c'])
  })
  it('puts one that changes columns on top', () => {
    expect(arrange('b123', 'ac4')).toEqual(['123b', 'a4c'])
    expect(arrange('b123', 'ca4')).toEqual(['123b', 'c4a'])
  })
})

describe('saving in beta mode', () => {
  const live = { ...team('a', 'Main', ['Amber', 'Lisa']), column: 1 }
  const save = (t: Team, beta = true) => teamToSave([live, { ...team('b', 'Test'), beta: true }], t, beta, 'new')
  it('tags new teams only then', () => {
    expect(save(team('c')).beta).toBe(true)
    expect(save(team('c'), false).beta).toBeUndefined()
  })
  it('makes a copy when who is in a live one changes', () => {
    expect(save({ ...live, members: ['Amber'] })).toEqual({ id: 'new', name: 'Main (beta)', members: ['Amber'], column: undefined, beta: true })
    expect(save({ ...live, members: ['Amber'] }, false)).toEqual({ ...live, members: ['Amber'] })
  })
  it('renames a live one, and changes a beta one, without a copy', () => {
    expect(save({ ...live, name: 'New' })).toEqual({ ...live, name: 'New' })
    expect(save({ ...team('b', 'Test', ['Lisa']), beta: true }).id).toBe('b')
  })
})

it('sets an element for one team only', () => {
  const teams = setMemberElement([{ ...team('a'), elements: { Traveler: 'Geo', Other: 'Pyro' } }, team('b')], 'a', 'Traveler', 'Cryo')
  expect(teams.map((t) => t.elements)).toEqual([{ Traveler: 'Cryo', Other: 'Pyro' }, undefined])
})

it('adds only teams that are not there yet', () => {
  expect(addTeams([team('a', 'Mine')], [team('a', 'Theirs'), team('b')]).map((t) => t.name)).toEqual(['Mine', 'b'])
})
