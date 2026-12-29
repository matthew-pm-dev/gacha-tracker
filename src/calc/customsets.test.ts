import { describe, expect, it } from 'vitest'
import { addSets, checkSet, likelySet, putSet, readName, tidySet, type CustomSet } from './customsets'

const set = (name: string, pieces: Record<string, string>, id = name): CustomSet => ({ id, name, pieces, style: 'ember' })
const others = [{ name: 'Real Set', pieces: { flower: 'Blossom of Testing', plume: 'Feather of Testing' } }]

it('tidies a name read off the game', () => {
  expect(readName('| Someone\'s  Madeup Blossom .,')).toBe("Someone's Madeup Blossom")
  expect(readName('~ 1 a')).toBeNull()
  expect(tidySet(set('  A  set ', { flower: ' x  y ', plume: '  ' }))).toMatchObject({ name: 'A set', pieces: { flower: 'x y' } })
})

describe('checking a set', () => {
  const error = (s: CustomSet) => checkSet(s, others).error
  it('needs a new name and a piece', () => {
    expect(error(set('', { flower: 'Something' }))).toMatch('a name')
    expect(error(set('real set', { flower: 'Something' }))).toMatch('already a set')
    expect(error(set('Mine', { flower: ' ' }))).toMatch('at least one')
    expect(error(set('Mine', { flower: 'ab' }))).toMatch('too short')
  })
  it('refuses names the reader could not tell apart, and points out close ones', () => {
    expect(error(set('Mine', { flower: 'Same Thing', plume: 'same thing' }))).toMatch('Two pieces')
    expect(error(set('Mine', { flower: 'blossom of testing' }))).toMatch('already in Real Set')
    expect(checkSet(set('Mine', { flower: 'Blossom of Tasting' }), others)).toEqual({ notes: [expect.stringMatching('Blossom of Testing')] })
    expect(checkSet(set('Mine', { flower: 'Completely Different' }), others)).toEqual({ notes: [] })
  })
})

it('changes a set in its place, or adds it', () => {
  const all = [set('A', {}), set('B', {})]
  expect(putSet(all, set('A2', {}, 'A')).map((s) => s.name)).toEqual(['A2', 'B'])
  expect(putSet(all, set('C', {})).map((s) => s.name)).toEqual(['A', 'B', 'C'])
})

it('adds the sets of a file without touching what is there', () => {
  const all = [set('A', { flower: 'Mine' })]
  const now = addSets(all, [set('a', { flower: 'Theirs', plume: 'Theirs too' }, 'x'), set('B', {}, 'A')])
  expect(now.map((s) => [s.name, s.pieces])).toEqual([['A', { flower: 'Mine', plume: 'Theirs too' }], ['B', {}]])
  expect(new Set(now.map((s) => s.id)).size).toBe(2)
  expect(addSets(now, now)).toEqual(now)
})

it('suggests the newest set without that slot', () => {
  const all = [set('A', {}), set('B', { flower: 'Has one' })]
  expect(likelySet(all, { slot: 'flower', name: 'New' })?.name).toBe('A')
  expect(likelySet(all, { slot: 'plume', name: 'New' })?.name).toBe('B')
  expect(likelySet([], { slot: 'plume', name: 'New' })).toBeUndefined()
})
