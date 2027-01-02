import { describe, expect, it } from 'vitest'
import { getGame } from '.'
import { gamePath, gameTabs, overviewPath, overviewView } from './tabs'

const full = getGame('genshin')!
const bare = { ...full, bank: undefined, pulls: undefined, events: undefined, gear: undefined }

describe('gameTabs', () => {
  it('lists every tab a game has, in order', () => {
    expect(gameTabs(full).map((t) => t.id)).toEqual(['summary', 'pulls', 'pull-history', 'history', 'events', 'loadouts', 'prices'])
  })
  it('leaves out what a game does not have', () => {
    expect(gameTabs(bare).map((t) => t.id)).toEqual(['summary', 'history', 'prices'])
    expect(gameTabs({ ...full, available: false })).toEqual([])
  })
})

describe('the Loadouts tab', () => {
  it('is also there while loadouts are still being built', () => {
    const soon = { ...bare, gearSoon: { icon: 'gem' as const, title: 'Soon' } }
    expect(gameTabs(soon).map((t) => t.id)).toEqual(['summary', 'history', 'loadouts', 'prices'])
    expect(gamePath(soon, 'loadouts')).toBe('/game/genshin/loadouts')
  })
})

describe('the Utilities tab', () => {
  it('is there only for games with utilities', () => {
    expect(gameTabs(getGame('arknights')!).map((t) => t.id)).toEqual(['summary', 'pulls', 'pull-history', 'history', 'events', 'utilities', 'prices'])
    expect(gamePath(full, 'utilities')).toBe('/game/genshin')
  })
  it('has an icon in the sidebar', () => {
    expect(gameTabs(getGame('arknights')!).find((t) => t.id === 'utilities')?.quick).toBe(true)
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

describe('the Overview', () => {
  it('opens on the view that matches the tab', () => {
    expect(overviewPath('events')).toBe('/?view=events')
    expect(overviewPath('summary')).toBe('/')
  })
  it('falls back to Spending', () => {
    expect(overviewPath()).toBe('/')
    expect(overviewPath('pull-history')).toBe('/')
    expect(overviewView('?view=nonsense').id).toBe('spending')
    expect(overviewView('').id).toBe('spending')
  })
  it('reads the open view from its own address', () => {
    expect(overviewView('?view=events').id).toBe('events')
  })
})
