import { describe, expect, it } from 'vitest'
import type { Banner, Pull } from '../db/types'
import { arknights } from '../games/arknights'
import { TITLED } from '../games/bannerartkey'
import type { PullData } from '../games/pulldata'
import arknightsData from '../games/pulldata/arknights.json'
import { bannerType, claimLeft, focusLeft, isStandard, laterStartFixes, bannerStats, nextIsFeatured, pullLabel, pullRows, runEnd, sparkLeft } from './pulls'
import { bannersNow, choiceFromData, correctedRuns, findRun, missingMids, newRun, quickPicks, sparkChoices } from './session'
import { standing } from './standing'

// Arknights' rules: guarantees counted on one banner, a free operator at 300, banners that overlap and
// share pity, and rate-ups the player chooses. Operators and numbers are made up.

const A = arknights.pulls!
let seq = 0
const run = (over: Partial<Banner> & Pick<Banner, 'id' | 'type' | 'startDate'>): Banner => ({
  gameId: 'arknights', name: over.id, featured: ['Ann', 'Bo'], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: '2026-01-01', updatedAt: '', ...over,
})
const pull = (bannerId: string, n: number, name: string, rarity = 6, over: Partial<Pull> = {}): Pull => ({
  id: `p${++seq}`, gameId: 'arknights', bannerId, n, name, rarity, kind: 'character', createdAt: `2026-01-02 ${String(seq).padStart(4, '0')}`, ...over,
})
const outcomes = (r: Banner, ps: Pull[]) => pullRows(A, [r], ps).map((x) => x.outcome)
const type = (id: string) => bannerType(A, id)!

describe('Arknights guarantees', () => {
  it('standard: after 150 pulls the next 6★ is a featured one, after 300 it is the other', () => {
    const r = run({ id: 's', type: 'standard', startDate: '2026-03-01', pulls: 310 })
    expect(outcomes(r, [pull('s', 80, 'Zed'), pull('s', 150, 'Ann')])).toEqual(['lost', 'win'])
    const ps = [pull('s', 80, 'Zed'), pull('s', 151, 'Ann'), pull('s', 240, 'Zed'), pull('s', 301, 'Bo')]
    expect(outcomes(r, ps)).toEqual(['lost', 'guaranteed', 'lost', 'guaranteed'])
    expect(focusLeft(A, r, ps)).toBeNull()
    expect(focusLeft(A, { ...r, pulls: 200 }, ps.slice(0, 2))).toBe(100)
    expect(nextIsFeatured(A, { ...r, pulls: 150 }, [])).toBe(true)
    expect(nextIsFeatured(A, { ...r, pulls: 149 }, [])).toBe(false)
  })

  it('an event banner promises its operator once, and nothing of that carries over', () => {
    const r = run({ id: 'e', type: 'event', startDate: '2026-03-01', featured: ['Ann'], pulls: 160 })
    expect(focusLeft(A, r, [pull('e', 20, 'Ann')])).toBeNull()
    expect(runEnd(A, r, [])).toEqual({ pity: 160, guaranteed: false })
    expect(standing(A, type('event'), [r], [], null).guaranteed).toBe(false)
  })

  it('at most: an off-rate 6★ just before the 150 starts the pity over', () => {
    const r = run({ id: 'e', type: 'event', startDate: '2026-03-01', featured: ['Ann'], pulls: 40 })
    expect(standing(A, type('event'), [r], [], r)).toMatchObject({ pity: 40, toFocus: 110, toFeatured: 209 })
    const late = { ...r, pulls: 170 }
    expect(standing(A, type('event'), [late], [pull('e', 145, 'Zed')], late)).toMatchObject({ pity: 25, toFocus: 0, guaranteed: true, toFeatured: 74 })
  })

  it('Joint Operation gives nothing but its featured 6★s', () => {
    const r = run({ id: 'j', type: 'joint', startDate: '2026-03-01', pulls: 30 })
    expect(outcomes(r, [pull('j', 5, 'Ann')])).toEqual(['guaranteed'])
    expect(standing(A, type('joint'), [r], [], r)).toMatchObject({ guaranteed: true, toFeatured: 69 })
  })

  it('limited: the extra operator at 300 leaves pity alone, and starts from 0 on every banner', () => {
    const r = run({ id: 'l', type: 'limited', startDate: '2026-03-01', pulls: 300 })
    const ps = [pull('l', 290, 'Bo')]
    expect(claimLeft(A, r, ps)).toBe(0)
    const all = [...ps, pull('l', 300, 'Ann', 6, { free: true })]
    expect(outcomes(r, all)).toEqual(['win', 'guaranteed'])
    expect(pullLabel(A, pullRows(A, [r], all)[1])).toBe('free pull')
    expect(claimLeft(A, r, all)).toBeNull()
    expect(runEnd(A, r, all).pity).toBe(10)
    expect(standing(A, type('limited'), [r], all, null)).toMatchObject({ pity: 0, toClaim: 300, toFeatured: 300 })
  })

  it('collab: its 6★ within 120, counted again from each one', () => {
    const r = run({ id: 'c', type: 'crossover', startDate: '2026-03-01', featured: ['Ann'], pulls: 180 })
    const ps = [pull('c', 60, 'Ann'), pull('c', 180, 'Ann')]
    expect(outcomes(r, ps)).toEqual(['win', 'spark'])
    expect(standing(A, type('crossover'), [r], ps, r).toSpark).toBe(120)
  })
})

describe('Arknights spark shop and recruitment', () => {
  const r = run({ id: 'l', type: 'limited', startDate: '2026-03-01', featuredMinor: ['Vi'], pulls: 320 })
  const data: PullData = { banners: [], items: { character: { 6: ['Ann', 'Bo', 'Old', 'Older'], 5: ['Vi'] } }, standard: {}, filler: {}, shops: { 'limited|2026-03-01': { 200: ['Older'], 300: ['Old'] } } }

  it('sells the rate-ups and the older limited operators', () => {
    expect(sparkChoices(A, data, r).map((c) => [c.item.name, c.item.rarity, c.cost])).toEqual([['Ann', 6, 300], ['Bo', 6, 300], ['Vi', 5, 75], ['Old', 6, 300], ['Older', 6, 200]])
    expect(sparkChoices(A, data, { ...r, type: 'event' })).toEqual([])
  })

  it('a purchase costs spark, not pity, and is neither a win, a loss nor the extra at 300', () => {
    const ps = [pull('l', 310, 'Bo'), pull('l', 320, 'Old', 6, { free: true, spark: 300 })]
    expect(outcomes(r, ps)).toEqual(['win', null])
    expect(outcomes(r, [pull('l', 320, 'Ann', 6, { free: true, spark: 300 })])).toEqual(['spark'])
    expect(sparkLeft(r, ps)).toBe(20)
    expect(claimLeft(A, r, ps)).toBe(0)
    expect(runEnd(A, r, ps).pity).toBe(10)
  })

  it('a recruited operator counts as a copy, but not as a pull', () => {
    const got = run({ id: 'x', type: 'recruitment', name: 'Bo', startDate: '2026-02-01', featured: [] })
    const rows = pullRows(A, [r, got], [pull('l', 310, 'Bo'), pull('x', 0, 'Bo', 6, { free: true, date: '2026-02-01' })])
    expect(rows.map((x) => [x.run.id, x.dupe.label])).toEqual([['x', 'New'], ['l', 'P2']])
    expect(bannerStats(A, [r, got], rows).map((s) => s.type)).toEqual(['limited'])
  })

  it('everyone on the recruitment list is a 6★ the game has', () => {
    const units = type('recruitment').outside!.units
    expect(units.length).toBeGreaterThan(20)
    const known = new Set((arknightsData as unknown as PullData).items.character![6])
    expect(units.filter((n) => !known.has(n))).toEqual([])
  })
})

describe('Arknights banners that overlap', () => {
  const data = {
    banners: [
      ['standard', '2026-03-01', '2026-03-15', ['Ann', 'Bo'], [], 'Standard 1'],
      ['event', '2026-03-08', '2026-03-22', ['Cy'], [], 'Some Event'],
      ['orient', '2026-03-05', '2026-03-19', ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo'], [], 'Orienteering 1'],
      ['celebration', '2026-03-05', '2026-03-19', ['Ann', 'Bo'], [], 'Hooray'],
    ],
    items: { character: { 6: ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Old'] } },
    standard: {},
    filler: {},
    also: { 'event|2026-03-08': ['Old'] },
  } as PullData
  const [standard, event, orient] = data.banners.map((b) => choiceFromData(A, b))
  const e = run({ id: 'e', type: 'event', startDate: '2026-03-08', featured: ['Cy'], pulls: 20, createdAt: '2026-03-10 1' })
  const ps = [pull('e', 5, 'Vi', 5, { date: '2026-03-10', createdAt: '2026-03-10 2' })]

  it('pity goes on from the banner pulled on last, even one that began later', () => {
    expect(newRun(A, standard, [e], ps, '2026-03-10').startPity).toBe(20)
    // Not for one that's over: later pulls aren't before it.
    expect(newRun(A, standard, [e], ps, '2026-04-10').startPity).toBe(0)
  })

  it('and the next banner starts from where that one ended', () => {
    const s = run({ id: 's', type: 'standard', startDate: '2026-03-01', startPity: 20, pulls: 10, createdAt: '2026-03-10 3' })
    const all = [...ps, pull('s', 3, 'Vi', 5, { date: '2026-03-10', createdAt: '2026-03-10 4' })]
    expect(standing(A, type('event'), [e, s], all, null).pity).toBe(30)
    expect(laterStartFixes(A, [e, s], all, 's')).toEqual([])
    // Going back to the first one doesn't make the second one's start wrong.
    const back = [...all, pull('e', 30, 'Vi', 5, { date: '2026-03-10', createdAt: '2026-03-10 5' })]
    expect(laterStartFixes(A, [{ ...e, pulls: 30 }, s], back, 'e')).toEqual([])
  })

  it('only running banners are offered: nothing here runs forever', () => {
    expect(bannersNow(A, data, '2026-03-10').map((b) => b.name)).toEqual(['Cy', 'Orienteering 1', 'Hooray', 'Ann & Bo'])
    expect(A.bannerTypes.filter(isStandard)).toEqual([])
  })

  it('a banner with chosen rate-ups keeps them', () => {
    const r = run({ id: 'o', type: 'orient', name: 'Orienteering 1', startDate: '2026-03-05', featured: ['Ann', 'Di', 'Flo'] })
    expect(findRun(A, [r], orient)).toBe(r)
    expect(correctedRuns(A, data, [r], [])).toEqual([])
  })

  it('a banner started before its rate-ups were known gets them later', () => {
    const r = run({ id: 's', type: 'standard', name: 'Standard Headhunting', startDate: '2026-03-01', featured: [] })
    expect(correctedRuns(A, data, [r], [])).toMatchObject([{ name: 'Ann & Bo', featured: ['Ann', 'Bo'] }])
  })

  it('older limited operators are offered on their own banner only', () => {
    expect(quickPicks(A, data, { ...e, featured: event.featured }, []).map((i) => i.name)).toEqual(['Cy', 'Old'])
  })

  it('a 5★ is certain in the first 10 pulls, not in every 10', () => {
    const long = { ...e, pulls: 60 }
    expect(missingMids(A, long, [])).toHaveLength(1)
    expect(missingMids(A, long, [])[0]).toBeLessThanOrEqual(10)
    expect(missingMids(A, long, ps)).toEqual([])
    expect(missingMids(A, { ...e, pulls: 6 }, [])).toEqual([])
  })
})

it('every Arknights banner type has a button', () => {
  expect(A.tabs!.flatMap((t) => t.types).sort()).toEqual(A.bannerTypes.map((t) => t.id).sort())
})

it('the updater knows which banners go by their title', () => {
  expect([...TITLED].sort()).toEqual(A.bannerTypes.filter((t) => t.titled).map((t) => t.id).sort())
})
