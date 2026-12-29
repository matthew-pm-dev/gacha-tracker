import { describe, expect, it } from 'vitest'
import { cardArt } from './cardart'
import { GAMES } from './index'
import type { GameId } from './types'

describe('art behind the Overview cards', () => {
  it('every game has a picture', () => {
    for (const g of GAMES) expect(cardArt(g.id)?.url, g.id).toContain(g.id)
  })

  it('a game without one gets none', () => {
    expect(cardArt('new-game' as GameId)).toBeUndefined()
  })
})
