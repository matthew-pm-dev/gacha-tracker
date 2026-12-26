import { describe, expect, it } from 'vitest'
import { keyDirection, neighbour, swipeDirection } from './switchGames'

describe('neighbour', () => {
  const games = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  it('goes round at the ends', () => {
    expect(neighbour(games, 'a', 1)?.id).toBe('b')
    expect(neighbour(games, 'c', 1)?.id).toBe('a')
    expect(neighbour(games, 'a', -1)?.id).toBe('c')
  })
  it('has none outside a game page', () => {
    expect(neighbour(games, '', 1)).toBeUndefined()
  })
})

describe('swipeDirection', () => {
  it('goes to the next game on a left swipe, the previous on a right one', () => {
    expect(swipeDirection(-120, 10, 200)).toBe(1)
    expect(swipeDirection(120, -10, 200)).toBe(-1)
  })
  it('ignores short, slanted and slow movements', () => {
    expect(swipeDirection(-40, 0, 200)).toBeNull()
    expect(swipeDirection(-120, 90, 200)).toBeNull()
    expect(swipeDirection(-120, 0, 900)).toBeNull()
  })
})

describe('keyDirection', () => {
  it('takes the arrows and A/D', () => {
    expect(['ArrowRight', 'd', 'D'].map(keyDirection)).toEqual([1, 1, 1])
    expect(['ArrowLeft', 'a', 'A'].map(keyDirection)).toEqual([-1, -1, -1])
    expect(keyDirection('w')).toBeNull()
  })
})
