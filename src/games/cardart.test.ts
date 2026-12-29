import { describe, expect, it } from 'vitest'
import { ART_DIM, cardArt, clampDim } from './cardart'
import { GAMES } from './index'
import type { GameId } from './types'

describe('art behind the Overview cards', () => {
  it('every game has a picture', () => {
    for (const g of GAMES) expect(cardArt(g.id)?.url, g.id).toContain(g.id)
  })

  it('a game without one gets none', () => {
    expect(cardArt('new-game' as GameId)).toBeUndefined()
  })

  it('is never dimmed less than text needs, or away completely', () => {
    expect(clampDim(10)).toBe(ART_DIM.min)
    expect(clampDim(85)).toBe(85)
    expect(clampDim(100)).toBe(ART_DIM.max)
  })
})
