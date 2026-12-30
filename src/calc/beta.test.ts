import { describe, expect, it } from 'vitest'
import type { GearPiece, Loadout, RosterEntry } from '../db/types'
import { betaName, betaPlan, taggable } from './beta'
import type { CustomSet } from './customsets'
import { sortBuilds } from './loadouts'

const piece = (id: string, set: string, beta?: boolean): GearPiece => ({ id, gameId: 'genshin', slot: 'flower', set, main: 'hp', stars: 5, substats: [], createdAt: '1', beta })
const build = (id: string, character: string, pieces: string[], beta?: boolean): Loadout => ({ id, gameId: 'genshin', character, name: id, pieces: Object.fromEntries(pieces.map((p, i) => [String(i), p])), createdAt: id, updatedAt: id, beta })
const who = (character: string, beta?: boolean): RosterEntry => ({ id: character, gameId: 'genshin', character, createdAt: '1', beta })
const set = (name: string, beta?: boolean): CustomSet => ({ id: name, name, pieces: {}, style: 'ember', beta })

it('names the beta copy of a build', () => {
  expect(betaName('Main', ['Main'])).toBe('Main (beta)')
  expect(betaName('Main', ['Main', 'Main (beta)'])).toBe('Main (beta 2)')
})

it('lists beta builds first in beta mode, and last without it', () => {
  const builds = [build('1', 'A', []), build('2', 'A', [], true), { ...build('3', 'A', []), order: 0 }]
  expect(sortBuilds(builds, true).map((b) => b.id)).toEqual(['2', '3', '1'])
  expect(sortBuilds(builds).map((b) => b.id)).toEqual(['3', '1', '2'])
})

it('lists beta artifacts, and live ones only since beta mode was turned on', () => {
  const at = (id: string, createdAt: string, beta?: boolean) => ({ ...piece(id, 'A', beta), createdAt })
  const gear = [at('old', '1'), at('old beta', '2', true), at('new', '4'), at('new beta', '5', true)]
  const ids = (show: 'beta' | 'live' | 'all', since: string | null = '3') => taggable(gear, show, since).map((p) => p.id)
  expect(ids('beta')).toEqual(['new beta', 'old beta'])
  expect(ids('live')).toEqual(['new'])
  expect(ids('all')).toEqual(['new beta', 'new', 'old beta'])
  expect(ids('live', null)).toEqual([])
})

describe('deleting beta data', () => {
  it('keeps what live builds need', () => {
    const plan = betaPlan({
      gear: [piece('a', 'Old', true), piece('b', 'Used'), piece('c', 'Unused', true)],
      builds: [build('live', 'Ann', ['a', 'b']), build('beta', 'Bob', ['c'], true)],
      roster: [who('Ann', true), who('Bob', true), who('Cid')],
      sets: [set('Used', true), set('Unused', true), set('Other')],
      teams: [],
    })
    expect(plan.pieces.map((p) => p.id)).toEqual(['a', 'c'])
    expect(plan.builds.map((l) => l.id)).toEqual(['beta'])
    expect(plan.emptied.map((l) => l.id)).toEqual(['live'])
    expect(plan.characters.map((r) => r.character)).toEqual(['Bob'])
    expect(plan.sets.map((s) => s.name)).toEqual(['Unused'])
  })
  it('takes beta teams, and keeps characters who are in a live one', () => {
    const team = (id: string, members: string[], beta?: boolean) => ({ id, name: id, members, beta })
    const plan = betaPlan({ gear: [], builds: [], roster: [who('Ann', true), who('Bob', true)], sets: [], teams: [team('live', ['Ann']), team('beta', ['Ann', 'Bob'], true)] })
    expect(plan.teams.map((t) => t.id)).toEqual(['beta'])
    expect(plan.characters.map((r) => r.character)).toEqual(['Bob'])
  })
})
