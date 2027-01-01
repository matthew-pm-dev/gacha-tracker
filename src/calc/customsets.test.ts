import { describe, expect, it } from 'vitest'
import type { GearSet } from '../games/gear/types'
import { addSets, checkSet, newestSets, placeFor, putSet, readName, readSetName, releasedSets, setsWith, suggestSet, tidySet, withFound, withOneName, type CustomSet } from './customsets'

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

it('goes by the name alone where all pieces have it', () => {
  const named = (name: string) => withOneName(set(name, {}), ['1', '2'])
  const real = [named('Testing Metal')]
  expect(named('Mine').pieces).toEqual({ 1: 'Mine', 2: 'Mine' })
  expect(checkSet(named('Madeup Blues'), real, true)).toEqual({ notes: [] })
  expect(checkSet(named('Testing Metel'), real, true).notes).toEqual([expect.stringMatching('Testing Metal')])
  expect(checkSet(named('testing-metal'), real, true).error).toMatch('already a set')
  expect(checkSet(named('ab'), real, true).error).toMatch('too short')
  expect(checkSet(named(' '), real, true).error).toMatch('a name')
})

it('puts a found piece in the set with that name, or a new one', () => {
  const mine = [set("Maker's Set", { flower: 'Has one', plume: 'Another' }, 'a')]
  const found = { slot: 'flower', name: 'Found' }
  expect(withFound(mine, found, { id: 'new', name: 'makers set' })).toEqual({ ...mine[0], pieces: { flower: 'Found', plume: 'Another' } })
  expect(withFound(mine, found, { id: 'new', name: 'makers set', style: 'dusk' }).style).toBe('dusk')
  expect(withFound(mine, found, { id: 'new', name: 'Other' })).toEqual({ id: 'new', name: 'Other', pieces: { flower: 'Found' }, style: 'tide' })
  expect(withFound(mine, found, { id: 'new', name: '' }).id).toBe('new')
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

it("finds the set's name in the lines under the substats", () => {
  expect(readSetName(['Madeup Set of Testing:(4)', 'v2-Piece Set: Increases', 'ATK by 1%.'])).toBe('Madeup Set of Testing')
  expect(readSetName(['Madeup Set With a Very Long Name', 'of Testing: (2) .', '2-Piece Set: HP'])).toBe('Madeup Set With a Very Long Name of Testing')
  expect(readSetName(['Madeup Set of Testing (4)', ''])).toBe('Madeup Set of Testing')
  expect(readSetName(['a lot of snow', ''])).toBeNull()
})

describe('where a found piece goes', () => {
  const mine = set('Madeup Things', { flower: 'Has one' })
  const all = [...others, set('Older', {}), mine]
  const found = { slot: 'plume', name: 'Something New', set: 'Madeup Thlngs', sure: true }
  it('into the set the game says, when nothing speaks against it', () => {
    expect(placeFor(all, found)).toEqual({ kind: 'fill', set: mine })
    expect(placeFor(all, { ...found, sure: false })).toEqual({ kind: 'ask', likely: mine })
    expect(placeFor(all, { ...found, slot: 'flower' })).toEqual({ kind: 'ask', likely: mine })
    expect(placeFor(all, { ...found, name: 'Feather of Tasting' })).toEqual({ kind: 'ask', likely: mine })
  })
  it('nowhere when the app has the set: its name was only read wrong', () => {
    expect(placeFor(all, { ...found, set: 'Real Set' })).toEqual({ kind: 'known' })
  })
  it('into a new set when the game says another one', () => {
    expect(placeFor(all, { ...found, set: 'Never Seen Before' })).toEqual({ kind: 'ask' })
  })
  it('without that, probably into the newest set without that slot', () => {
    expect(placeFor(all, { slot: 'plume', name: 'New' })).toEqual({ kind: 'ask', likely: mine })
    expect(placeFor(all, { slot: 'flower', name: 'New' })).toMatchObject({ likely: { name: 'Older' } })
    expect(placeFor(others, { slot: 'plume', name: 'New' })).toEqual({ kind: 'ask', likely: undefined })
  })
})

it('suggests the set another one is by now', () => {
  const real: GearSet[] = [{ name: 'Song of Made Things', pieces: { flower: 'Petal of A', plume: 'Feather of B' } }, { name: 'Only a Crown', pieces: { circlet: 'Crown of C' } }]
  expect(suggestSet(real, { name: 'Song of Made Thing' })?.name).toBe('Song of Made Things')
  expect(suggestSet(real, { name: 'Working Title', pieces: { flower: 'petal of a', plume: 'Another' } })?.name).toBe('Song of Made Things')
  expect(suggestSet(real, { name: 'Working Title', pieces: { flower: 'Another' } })).toBeUndefined()
  expect(suggestSet(real, { name: 'Working Title' })).toBeUndefined()
  // Only sets that have the slots, except the player's own: those may just not have the name yet.
  expect(setsWith([...real, set('Mine', {})], ['flower', 'plume']).map((s) => s.name)).toEqual(['Song of Made Things', 'Mine'])
})

it('lists the newest sets first, less rare ones last', () => {
  const real = (name: string, stars: number, released?: string): GearSet => ({ name, pieces: {}, stars, released })
  const list = [real('Weak but new', 4, '2030-05-01'), real('Old', 5, '2030-01-01'), real('B', 5, '2030-03-01'), real('A', 5, '2030-03-01'), real('Undated', 5), real('Weak', 4, '2030-01-01'), set('Mine', {}), set('Mine too', {})]
  expect(newestSets(list).map((s) => s.name)).toEqual(['Mine too', 'Mine', 'Undated', 'A', 'B', 'Old', 'Weak but new', 'Weak'])
})

it('finds the sets that are out by now', () => {
  const real: GearSet[] = [{ name: "Maker's Set", pieces: { flower: 'Madeup Blossom' } }, { name: 'Other', pieces: {} }]
  const same = set("Maker's Set", { flower: 'Madeup Blossom' })
  const byPiece = set('Working Title', { flower: 'Madeup Blossom' })
  expect(releasedSets(real, [same, byPiece, set('Not out', {})], ["Maker's Set", 'Other', 'Makers set', 'Makers set', 'Gone'])).toEqual([{ to: real[0], own: [same, byPiece], from: ["Maker's Set", 'Working Title', 'Makers set'] }])
  // Nothing to do about artifacts that have the real name.
  expect(releasedSets(real, [], ["Maker's Set", 'Other'])).toEqual([])
})
