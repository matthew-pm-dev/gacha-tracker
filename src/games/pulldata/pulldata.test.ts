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
      // HI3's lower ones are stigmata, as rare as the weapon.
      if (game.id !== 'hi3') expect(data.banners.filter((b) => b[4].some((n) => tops.has(n))).map(name)).toEqual([])
    })
  }

  // Only finished ones: the wiki fills in coming banners bit by bit, and that mustn't stop an update.
  it('Genshin weapon banners feature two 5★s and five 4★s', async () => {
    const data = (await loadPullData('genshin'))!
    expect(data.banners.filter((b) => b[0] === 'weapon' && b[2] < '2027' && (b[3].length !== 2 || b[4].length !== 5))).toEqual([])
  })

  it('random 4★s: newcomers only after their first banner, special weapons never', async () => {
    const pool = (await loadPullData('genshin'))!.midPool!
    const since = (name: string) => Object.entries(pool).find(([, names]) => names.includes(name))?.[0]
    expect(since('Noelle')).toBe('')
    expect(since('Kachina')).toBe('2024-10-09') // rate-up only from 2024-08-28
    for (const name of ["Xiphos' Moonlight", 'Breezeborne Refrain', 'Amber']) expect(since(name)).toBeUndefined()
  })
})
