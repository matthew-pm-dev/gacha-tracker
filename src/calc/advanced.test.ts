import { expect, it } from 'vitest'
import type { GearPiece, Loadout, RosterEntry } from '../db/types'
import { withoutAdvanced } from './advanced'

const piece = (id: string, set: string, beta?: boolean): GearPiece => ({ id, gameId: 'genshin', slot: 'flower', set, main: 'hp', stars: 5, substats: [], createdAt: '1', beta })
const build = (id: string, character: string, pieces: Record<string, string>, beta?: boolean): Loadout => ({ id, gameId: 'genshin', character, name: id, pieces, createdAt: id, updatedAt: id, beta })
const who = (character: string, beta?: boolean): RosterEntry => ({ id: character, gameId: 'genshin', character, createdAt: '1', beta })

it('leaves out what advanced features made', () => {
  const mixed = build('mixed', 'Ann', { flower: 'real', plume: 'own', sands: 'beta' })
  const shown = withoutAdvanced(
    {
      gear: [piece('real', 'Real'), piece('own', 'Own'), piece('beta', 'Real', true)],
      builds: [mixed, build('beta', 'Bob', { flower: 'real' }, true), build('only own', 'Ann', { flower: 'own' }), build('empty', 'Ann', {})],
      roster: [who('Ann', true), who('Bob', true), who('Cid')],
      teams: [{ id: '1', name: 'Both', members: ['Bob', 'Cid', 'Not added'] }, { id: '2', name: 'Beta', members: ['Bob'] }, { id: '3', name: 'Tagged', members: ['Cid'], beta: true }],
    },
    new Set(['Real']),
  )
  expect(shown.gear.map((p) => p.id)).toEqual(['real'])
  expect(shown.builds.map((l) => l.id)).toEqual(['mixed', 'empty'])
  expect(shown.roster.map((r) => r.character)).toEqual(['Ann', 'Cid'])
  expect(shown.teams).toEqual([{ id: '1', name: 'Both', members: ['Cid', 'Not added'] }])
})
