import { describe, expect, it } from 'vitest'
import { GAMES } from '..'
import { loadPullData } from '.'

describe('built-in banner lists', () => {
  for (const game of GAMES) {
    it(`${game.id}: every banner features top-rarity items, and none is listed as a lower-rarity rate-up`, async () => {
      const data = await loadPullData(game.id)
      if (!data) return
      const top = game.pulls!.rarities[0]
      const tops = new Set(Object.values(data.items).flatMap((byRarity) => byRarity[top] ?? []))
      const name = (b: (typeof data.banners)[number]) => `${b[1]} ${b[5]}`
      expect(data.banners.filter((b) => !b[3].length || b[3].some((n) => !tops.has(n))).map(name)).toEqual([])
      expect(data.banners.filter((b) => b[4].some((n) => tops.has(n))).map(name)).toEqual([])
    })
  }

  it('Genshin weapon banners feature two 5★s and five 4★s', async () => {
    const data = (await loadPullData('genshin'))!
    expect(data.banners.filter((b) => b[0] === 'weapon' && (b[3].length !== 2 || b[4].length !== 5))).toEqual([])
  })
})
