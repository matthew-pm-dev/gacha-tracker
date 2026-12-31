import { describe, expect, it } from 'vitest'
import { endfield } from '../games/endfield'
import { genshin } from '../games/genshin'
import type { Banner, Pull } from '../db/types'
import { bannerType, pullRows } from './pulls'
import { standing } from './standing'

const G = genshin.pulls!
const E = endfield.pulls!

let seq = 0
function run(over: Partial<Banner> & Pick<Banner, 'id' | 'name' | 'startDate'>): Banner {
  return { gameId: 'genshin', type: 'character', featured: [], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: '', updatedAt: '', ...over }
}
function pull(bannerId: string, n: number, name: string, rarity: number, over: Partial<Pull> = {}): Pull {
  seq++
  return { id: `p${seq}`, gameId: 'genshin', bannerId, n, name, rarity, kind: 'character', createdAt: String(seq).padStart(4, '0'), ...over }
}

describe('where a banner type stands', () => {
  const char = bannerType(G, 'character')!

  it('Genshin: worst case is the rest of this pity plus a full one on a 50/50, just the rest when guaranteed', () => {
    const old = run({ id: 'a', name: 'Odette', startDate: '2026-08-12', featured: ['Odette'], pulls: 40 })
    // 10 pity, 50/50 carried into a banner not pulled on yet.
    expect(standing(G, char, [old], [pull('a', 30, 'Odette', 5)], null)).toMatchObject({ pity: 10, guaranteed: false, toHardPity: 80, toFeatured: 170, toSpark: null, worst: { pulls: 180, built: 10, by: 'pity' } })
    // Lost at 30: guaranteed.
    expect(standing(G, char, [old], [pull('a', 30, 'Diluc', 5)], null)).toMatchObject({ pity: 10, guaranteed: true, toFeatured: 80, worst: { pulls: 90, built: 10 } })
    // Pulling on the current banner: its own count.
    const cur = run({ id: 'b', name: 'Vesna', startDate: '2026-09-23', featured: ['Vesna'], startPity: 10, startGuaranteed: true, pulls: 25 })
    expect(standing(G, char, [old, cur], [pull('a', 30, 'Diluc', 5)], cur)).toMatchObject({ pity: 35, toFeatured: 55 })
  })

  it('Endfield operators: no guarantee, the 120 spark on the current banner decides; gone once a featured unit came', () => {
    const t = bannerType(E, 'character')!
    const cur = run({ id: 'k', gameId: 'endfield', name: 'Kay', startDate: '2026-11-01', featured: ['Kay'], startPity: 20, pulls: 50 })
    expect(standing(E, t, [cur], [], cur)).toMatchObject({ pity: 70, toHardPity: 10, toSpark: 70, toFeatured: 70, worst: { pulls: 120, built: 50, by: 'banner' } })
    expect(standing(E, t, [cur], [], null)).toMatchObject({ toSpark: 120, toFeatured: 120 })
    const won = [pull('k', 30, 'Kay', 6)]
    expect(standing(E, t, [cur], won, cur)).toMatchObject({ pity: 20, toSpark: null, toFeatured: null, worst: { pulls: 120, built: 0, next: true } })
    // One from the free 10-pull doesn't use up the 120.
    const free = [pull('k', 30, 'Kay', 6, { free: true })]
    expect(standing(E, t, [cur], free, cur)).toMatchObject({ pity: 70, toSpark: 70, worst: { pulls: 120, built: 50 } })
    const all = { ...cur, startPity: 0, pulls: 120 }
    expect(pullRows(E, [all], [...free, pull('k', 120, 'Kay', 6)]).map((r) => r.outcome)).toEqual(['win', 'spark'])
  })

  it("Endfield's Arsenal: pity starts fresh on each banner, the featured weapon by 80", () => {
    const t = bannerType(E, 'weapon')!
    const old = run({ id: 'w', gameId: 'endfield', name: 'Old', type: 'weapon', startDate: '2026-10-01', featured: ['Old'], pulls: 30 })
    expect(standing(E, t, [old], [], null)).toMatchObject({ pity: 0, toHardPity: 40, toFeatured: 80 })
    const cur = run({ id: 'x', gameId: 'endfield', name: 'New', type: 'weapon', startDate: '2026-11-01', featured: ['New'], pulls: 30 })
    expect(standing(E, t, [old, cur], [], cur)).toMatchObject({ pity: 30, toHardPity: 10, toFeatured: 50 })
  })
})
