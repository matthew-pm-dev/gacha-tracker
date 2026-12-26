import { describe, expect, it } from 'vitest'
import { allBanners, standardChoices } from '../calc/session'
import { GAMES } from './index'
import { artFiles, bannerArt } from './bannerart'
import { bannerArtKey, itemArtKey } from './bannerartkey'
import { loadPullData } from './pulldata'

describe('banner art', () => {
  it('names a file after the banner', () => {
    expect(bannerArtKey({ type: 'character', startDate: '2026-01-02', name: 'Robin • Summeretto', featured: ['x'] })).toBe('character-2026-01-02-robin-summeretto')
    expect(bannerArtKey({ type: 'weapon', startDate: '2026-01-02', name: 'Über & Blade!', featured: ['x'] })).toBe('weapon-2026-01-02-uber-blade')
    expect(bannerArtKey({ type: 'standard', startDate: '2000-01-01', name: 'Standard Wish', featured: [] })).toBe('standard')
  })

  it("a banner without its own picture uses its item's", () => {
    const vita = { type: 'astralop', startDate: '2031-01-02', name: 'Vita', featured: ['Vita'] }
    expect(bannerArt('hi3', vita)).toContain('vita')
    expect(bannerArt('hi3', { ...vita, name: 'Nobody', featured: ['Nobody'] })).toBeUndefined()
  })

  it('every art file belongs to a listed banner or its item', async () => {
    const known = new Set<string>()
    for (const g of GAMES) {
      const data = await loadPullData(g.id)
      if (!g.pulls || !data) continue
      for (const b of [...allBanners(g.pulls, data), ...standardChoices(g.pulls)]) {
        known.add(`${g.id}/${bannerArtKey(b)}`)
        for (const name of b.featured) known.add(`${g.id}/${itemArtKey(name)}`)
      }
    }
    expect(artFiles().length).toBeGreaterThan(0)
    expect(artFiles().filter((f) => !known.has(f))).toEqual([])
  })
})
