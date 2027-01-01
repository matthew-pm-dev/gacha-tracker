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
      // Arknights' next standard banner is listed before its operators are known.
      const waiting = (b: (typeof data.banners)[number]) => game.id === 'arknights' && b[0] === 'standard' && !b[3].length
      expect(data.banners.filter((b) => (!b[3].length && !waiting(b)) || b[3].some((n) => !tops.has(n))).map(name)).toEqual([])
      // HI3's lower ones are stigmata, as rare as the weapon.
      if (game.id !== 'hi3') expect(data.banners.filter((b) => b[4].some((n) => tops.has(n))).map(name)).toEqual([])
    })
  }

  it('the times banners open and close are within a day and a half of their days', async () => {
    const off = (day: string, time = '') => !!time && !(Math.abs(Date.parse(time) - Date.parse(`${day}T12:00:00Z`)) <= 36 * 3_600_000)
    for (const game of GAMES) expect((await loadPullData(game.id))?.banners.filter((b) => off(b[1], b[7]?.[0]) || off(b[2], b[7]?.[1])) ?? []).toEqual([])
  })

  it("Arknights' chosen rate-ups: the lists have enough to choose from", async () => {
    const { bannerTypes } = GAMES.find((g) => g.id === 'arknights')!.pulls!
    const banners = (await loadPullData('arknights'))!.banners.flatMap((b) => bannerTypes.filter((t) => t.id === b[0] && t.choose).map((t) => ({ b, choose: t.choose! })))
    expect(banners.length).toBeGreaterThan(0)
    expect(banners.filter(({ b, choose }) => b[3].length <= choose[0] || b[4].length <= choose[1])).toEqual([])
  })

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
