import { describe, expect, it } from 'vitest'
import { GAMES } from '../games'
import { genshin } from '../games/genshin'
import { hsr } from '../games/hsr'
import { loadPullData } from '../games/pulldata'
import { ownersText, shownName } from './names'

const G = genshin.pulls!

describe('shown names', () => {
  it('adds titles, also inside a banner name', () => {
    expect(shownName(G, 'Anastasya')).toBe('Tsaritsa Anastasya')
    expect(shownName(G, 'Anastasya & Danica')).toBe('Tsaritsa Anastasya & Danica')
    expect(shownName(G, 'Furina')).toBe('Furina')
  })
})

describe('weapon owners', () => {
  it('names them in the order of the weapons', async () => {
    const data = await loadPullData('genshin')
    expect(ownersText(G, data, ['Silverdawn', 'Torrents of Spring'])).toBe("Tsaritsa Anastasya's & Danica's weapons")
    expect(ownersText(G, data, ['Splendor of Tranquil Waters'])).toBe("Furina's weapon")
    expect(ownersText(G, data, ['Elegy for the End', 'The Daybreak Chronicles'])).toBe("Venti's weapons")
    expect(ownersText(G, data, ['Splendor of Tranquil Waters', 'Nobody’s Sword'])).toBe("Splendor of Tranquil Waters: Furina's")
    expect(ownersText(G, data, ['Splendor of Tranquil Waters'], true)).toBe('Furina')
    expect(ownersText(G, data, ['Furina'])).toBe('')
    expect(ownersText(G, null, ['Silverdawn'])).toBe('')
    expect(ownersText(hsr.pulls!, await loadPullData('hsr'), ['Along the Passing Shore'])).toBe("Acheron's Light Cone")
  })

  it('every built-in weapon banner has known owners, who are characters in the lists', async () => {
    for (const game of GAMES) {
      const data = await loadPullData(game.id)
      if (!data) continue
      const chars = new Set(Object.values(data.items.character ?? {}).flat())
      const weapons = data.banners.filter((b) => b[0] === 'weapon').flatMap((b) => b[3])
      expect(weapons.filter((w) => !chars.has(data.owners?.[w] ?? ''))).toEqual([])
    }
  })
})
