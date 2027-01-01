import { expect, it } from 'vitest'
import list from '../games/gear/genshin-sets.json'
import type { GearSet } from '../games/gear/types'
import { shortSetName, suggestBuildName, withShortNames } from './setnames'

const real = list as unknown as GearSet[]
const FIVE = ['flower', 'plume', 'sands', 'goblet', 'circlet']
const set = (name: string, more: Partial<GearSet> = {}): GearSet => ({ name, pieces: Object.fromEntries(FIVE.map((s) => [s, `${s} x`])), stars: 5, ...more })
const pieces = (...sets: string[]) => sets.map((s) => ({ set: s }))

it('guesses what players call a set', () => {
  const short = (name: string) => shortSetName(name, real).short
  expect(['Noblesse Oblige', "Silken Moon's Serenade", 'Crimson Witch of Flames', "Nymph's Dream", 'The Exile', 'Lavawalker'].map(short)).toEqual(['Noblesse', 'Silken Moon', 'Crimson Witch', 'Nymph', 'Exile', 'Lavawalker'])
})

it('says more when the first word is vague', () => {
  const short = (name: string) => shortSetName(name, real).short
  expect(['Pale Flame', 'Golden Troupe', 'Flower of Paradise Lost', 'Heart of the Furnace', "Night of the Sky's Unveiling"].map(short)).toEqual(['Pale Flame', 'Golden Troupe', 'Paradise Lost', 'Furnace', "Sky's Unveiling"])
})

it('never gives two sets the same name', () => {
  const sets = [set('Marvelous Things', { short: 'Marvelous' }), set('Tremendous Deed', { short: 'Tremendous' })]
  expect(shortSetName('Marvelous Deeds', sets)).toEqual({ short: 'Marvelous Deeds', unsure: false })
  expect(shortSetName("Tremendous's End", sets)).toEqual({ short: "Tremendous's End", unsure: true })
})

it('keeps names it had, and only adds missing ones', () => {
  const before = [set('Noblesse Oblige', { short: 'By Hand' })]
  const now = withShortNames([set('Noblesse Oblige'), set('Vermillion Hereafter'), set('Lone Crown', { pieces: { circlet: 'C' } }), set('Weak Things', { stars: 3 })], before)
  expect(now.sets.map((s) => s.short)).toEqual(['By Hand', 'Vermillion', undefined, undefined])
  expect(now.added).toEqual([{ name: 'Vermillion Hereafter', short: 'Vermillion', unsure: false }])
  expect(withShortNames(now.sets, now.sets).added).toEqual([])
})

it("has a different short name for each of Genshin's sets", () => {
  expect(withShortNames(real, real).added).toEqual([])
  const shorts = real.flatMap((s) => s.short ?? [])
  expect(shorts.length).toBeGreaterThan(50)
  expect(new Set(shorts.map((s) => s.toLowerCase())).size).toBe(shorts.length)
})

it('names a build after its sets', () => {
  const [n, e, x] = ['Noblesse Oblige', 'Emblem of Severed Fate', 'Pale Flame']
  const name = (...p: string[]) => suggestBuildName(real, pieces(...p), [])
  expect(name(n, n, n, n, e)).toBe('Noblesse')
  expect(name(e, n, n, e, x)).toBe('Emblem + Noblesse')
  expect(name(n, n, n, e, e)).toBe('Emblem + Noblesse')
  expect(name(n, n, e, x)).toBe('Noblesse')
  expect(name(n, e, x)).toBe('Main')
  expect(name()).toBe('Main')
})

it('puts the newest of two sets first, whichever slots they are in', () => {
  const sets = [set('Older One', { short: 'Older', released: '2021-01-01' }), set('Newer One', { short: 'Newer', released: '2026-01-01' }), set('Also Old', { short: 'Also', released: '2021-01-01' }), set('Mine', { short: 'Mine', style: 'plain' })]
  const name = (...p: string[]) => suggestBuildName(sets, pieces(...p), [])
  expect(name('Older One', 'Older One', 'Newer One', 'Newer One')).toBe('Newer + Older')
  expect(name('Older One', 'Older One', 'Older One', 'Newer One', 'Newer One')).toBe('Newer + Older')
  expect(name('Older One', 'Older One', 'Also Old', 'Also Old')).toBe('Also + Older')
  expect(name('Newer One', 'Newer One', 'Mine', 'Mine')).toBe('Mine + Newer')
})

it('says which one has four pieces when there is another bonus', () => {
  const sets = [set('Older One', { short: 'Older', released: '2021-01-01' }), set('Newer One', { short: 'Newer', released: '2026-01-01' }), set('Third One', { short: 'Third', released: '2023-01-01' })]
  const name = (...p: string[]) => suggestBuildName(sets, pieces(...p.map((x) => `${x} One`)), [])
  expect(name('Newer', 'Older', 'Older', 'Newer', 'Older', 'Older')).toBe('4pc Older + Newer')
  expect(name('Newer', 'Older', 'Older', 'Newer', 'Third', 'Third')).toBe('Newer + Third + Older')
  expect(name('Newer', 'Newer', 'Newer', 'Newer', 'Third', 'Older')).toBe('Newer')
  expect(name('Newer', 'Newer', 'Newer', 'Older', 'Older', 'Older')).toBe('Newer + Older')
})

it('never suggests a name that is taken', () => {
  const four = pieces(...Array<string>(4).fill('Noblesse Oblige'))
  expect(suggestBuildName(real, four, ['Main'])).toBe('Noblesse')
  expect(suggestBuildName(real, four, ['noblesse'])).toBe('Noblesse 2')
  expect(suggestBuildName(real, four, ['Noblesse', 'Noblesse 2'])).toBe('Noblesse 3')
  expect(suggestBuildName(real, [], ['Main'])).toBe('Build 2')
  expect(suggestBuildName(real, [], ['Main', 'Build 3'])).toBe('Build 4')
})

it('guesses for a set the player added', () => {
  expect(suggestBuildName([...real, set('Gizmatic Contraption', { style: 'plain' })], pieces('Gizmatic Contraption', 'Gizmatic Contraption'), [])).toBe('Gizmatic')
})
