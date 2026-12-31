import { describe, expect, it } from 'vitest'
import { addWorn, attachedFirst, copyInTeams, justWorn, orderWithout, sharedInTeam, teamBuilds, toggleTeamBuild, type Worn } from './conflicts'
import type { Team } from './teams'

const build = (id: string, character: string, pieces: string[], element?: string) => ({ id, character, element, pieces: Object.fromEntries(pieces.map((p) => [p[0], p])) })
const team = (more: Partial<Team> = {}): Team => ({ id: 't', name: 'Team', members: ['Amber', 'Lisa', 'Kaeya'], ...more })

describe('artifacts shared in a team', () => {
  const builds = [build('a1', 'Amber', ['f1', 's1']), build('a2', 'Amber', ['f2', 's2']), build('l1', 'Lisa', ['f1', 's2']), build('l2', 'Lisa', ['f3', 's1']), build('k1', 'Kaeya', ['f1', 's9']), build('x', 'Diluc', ['s1'])]
  const shared = (t: Team, id: string) => Object.fromEntries(sharedInTeam(t, builds.find((b) => b.id === id)!, builds))
  it('checks all builds of the others when none are attached', () => {
    expect(shared(team(), 'a1')).toEqual({ f1: ['Lisa', 'Kaeya'], s1: ['Lisa'] })
  })
  it('checks only attached ones of whoever has some', () => {
    expect(shared(team({ builds: ['l2'] }), 'a1')).toEqual({ f1: ['Kaeya'], s1: ['Lisa'] })
    expect(shared(team({ builds: ['l1', 'l2'] }), 'a1')).toEqual({ f1: ['Lisa', 'Kaeya'], s1: ['Lisa'] })
  })
  it('says nothing about a build that is not the attached one', () => {
    expect(shared(team({ builds: ['a2'] }), 'a1')).toEqual({})
    expect(shared(team({ builds: ['a2'] }), 'a2')).toEqual({ s2: ['Lisa'] })
  })
  it('says nothing when it is off, or about someone who is not in the team', () => {
    expect(shared(team({ quiet: true }), 'a1')).toEqual({})
    expect(shared(team({ members: ['Amber', 'Kaeya'] }), 'a1')).toEqual({ f1: ['Kaeya'] })
  })
  it('ignores attached builds that were deleted', () => {
    expect(shared(team({ builds: ['gone'] }), 'a1')).toEqual(shared(team(), 'a1'))
  })
  it('goes by the element someone has in the team', () => {
    const own = [build('c', 'Lisa', ['f1'], 'Cryo'), build('p', 'Lisa', ['f2'], 'Pyro')]
    const ids = (t: Team) => teamBuilds(t, 'Lisa', own).map((b) => b.id)
    expect(ids(team({ elements: { Lisa: 'Pyro' } }))).toEqual(['p'])
    expect(ids(team({ elements: { Lisa: 'Pyro' }, builds: ['c'] }))).toEqual(['p'])
    expect(ids(team())).toEqual(['c', 'p'])
  })
})

describe('attaching builds', () => {
  it('goes on and off, for one team', () => {
    const on = toggleTeamBuild([team(), team({ id: 'u' })], 't', 'a')
    expect(on.map((t) => t.builds)).toEqual([['a'], undefined])
    expect(toggleTeamBuild(on, 't', 'a')[0].builds).toEqual([])
  })
  it('takes the beta copy of a build along', () => {
    const teams = [team({ builds: ['a', 'b'] }), team({ builds: ['a'], beta: true }), team()]
    expect(copyInTeams(teams, 'a', 'n').map((t) => t.builds)).toEqual([['a', 'n', 'b'], ['n'], undefined])
  })
  it('puts them first, and keeps where they are without the team', () => {
    const at = (s: string) => [...s].map((id) => ({ id }))
    expect(attachedFirst(at('abcd'), ['c', 'd']).map((b) => b.id).join('')).toBe('cdab')
    expect(orderWithout([...'abcd'], [...'dcba'], ['c', 'd']).join('')).toBe('badc')
    expect(orderWithout([...'abcd'], [...'dcab'], ['b', 'c']).join('')).toBe('dcba')
    expect(orderWithout([...'abc'], [...'cab']).join('')).toBe('cab')
  })
})

describe('just equipped', () => {
  const at = (hour: number) => new Date(Date.UTC(2026, 0, 1, hour)).toISOString()
  const worn = (piece: string, by: string, hour = 0, beta?: boolean): Worn => ({ piece, slot: piece[0], by, at: at(hour), beta })
  const list = [worn('f1', 'Amber'), worn('s1', 'Lisa', 2)]
  const check = (l: Worn[], hour: number, hours = 3, beta = false) => Object.fromEntries(justWorn(l, ['f1', 's1'], 'Kaeya', { hours, now: Date.parse(at(hour)), beta }))
  it('counts for as long as the player chose', () => {
    expect(check(list, 2.5)).toEqual({ f1: 'Amber', s1: 'Lisa' })
    expect(check(list, 3)).toEqual({ s1: 'Lisa' })
    expect(check(list, 3, 6)).toEqual({ f1: 'Amber', s1: 'Lisa' })
    expect(check(list, 2.5, 0)).toEqual({})
  })
  it('never warns about their own', () => {
    expect(justWorn(list, ['f1'], 'Amber', { hours: 3, now: Date.parse(at(1)) }).size).toBe(0)
  })
  it('forgets who lost it, and what was in the slot before', () => {
    expect(check(addWorn(list, worn('f1', 'Lisa', 2)), 2)).toEqual({ f1: 'Lisa', s1: 'Lisa' })
    expect(check(addWorn(list, worn('f2', 'Amber', 2)), 2)).toEqual({ s1: 'Lisa' })
  })
  it('keeps the beta account apart', () => {
    const both = addWorn(list, worn('f1', 'Lisa', 2, true))
    expect(check(both, 2)).toEqual({ f1: 'Amber', s1: 'Lisa' })
    expect(check(both, 2, 3, true)).toEqual({ f1: 'Lisa' })
  })
  it('clears out old ones', () => {
    expect(addWorn(list, worn('g1', 'Kaeya', 25)).map((w) => w.piece)).toEqual(['s1', 'g1'])
  })
})
