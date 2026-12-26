import { describe, expect, it } from 'vitest'
import { getGame } from '.'
import { gamePath, gameTabs } from './tabs'

const full = getGame('genshin')!
const bare = { ...full, bank: undefined, pulls: undefined, events: undefined }

describe('gameTabs', () => {
  it('lists every tab a game has, in order', () => {
    expect(gameTabs(full).map((t) => t.id)).toEqual(['summary', 'pulls', 'pull-history', 'history', 'events', 'prices'])
  })
  it('leaves out what a game does not have', () => {
    expect(gameTabs(bare).map((t) => t.id)).toEqual(['summary', 'history', 'prices'])
    expect(gameTabs({ ...full, available: false })).toEqual([])
  })
})

describe('gamePath', () => {
  it('keeps the tab when the game has it', () => {
    expect(gamePath(full, 'events')).toBe('/game/genshin/events')
    expect(gamePath(bare, 'prices')).toBe('/game/genshin/prices')
  })
  it('falls back to Summary', () => {
    expect(gamePath(full)).toBe('/game/genshin')
    expect(gamePath(full, 'summary')).toBe('/game/genshin')
    expect(gamePath(bare, 'events')).toBe('/game/genshin')
    expect(gamePath(full, 'nonsense')).toBe('/game/genshin')
    expect(gamePath({ ...full, available: false }, 'events')).toBe('/game/genshin')
  })
})
