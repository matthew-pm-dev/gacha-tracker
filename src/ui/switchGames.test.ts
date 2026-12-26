import { describe, expect, it } from 'vitest'
import { keyDirection, movement, neighbour, swipeDirection } from './switchGames'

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

describe('movement', () => {
  it('tells a swipe from scrolling', () => {
    expect(movement(-15, 3)).toBe('swipe')
    expect(movement(3, 15)).toBe('scroll')
    expect(movement(-15, 12)).toBe('scroll')
  })
  it('waits until the finger has moved a little', () => {
    expect(movement(-5, 2)).toBeNull()
  })
})

describe('swipeDirection', () => {
  it('goes to the next game on a left swipe, the previous on a right one', () => {
    expect(swipeDirection(-120, 200, 390)).toBe(1)
    expect(swipeDirection(120, 200, 390)).toBe(-1)
  })
  it('takes a slow swipe only when it goes far', () => {
    expect(swipeDirection(-100, 900, 390)).toBeNull()
    expect(swipeDirection(-140, 900, 390)).toBe(1)
  })
  it('ignores short ones', () => {
    expect(swipeDirection(-40, 200, 390)).toBeNull()
  })
})

describe('keyDirection', () => {
  it('takes the arrows and A/D', () => {
    expect(['ArrowRight', 'd', 'D'].map(keyDirection)).toEqual([1, 1, 1])
    expect(['ArrowLeft', 'a', 'A'].map(keyDirection)).toEqual([-1, -1, -1])
    expect(keyDirection('w')).toBeNull()
  })
})
