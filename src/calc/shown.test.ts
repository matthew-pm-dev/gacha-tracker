import { describe, expect, it } from 'vitest'
import { KEEP_MINUTES, keepPicked, openingPick, pickShown, shownIds } from './shown'

const ALL = ['a', 'b', 'c'] as const

describe('showing several at once', () => {
  it('an empty list, or one with only unknown ids, is all of them', () => {
    expect(shownIds(ALL, [])).toEqual(['a', 'b', 'c'])
    expect(shownIds(ALL, ['gone'])).toEqual(['a', 'b', 'c'])
    expect(shownIds(ALL, ['c', 'gone', 'a'])).toEqual(['a', 'c'])
  })

  it('a plain click shows only that one', () => {
    expect(pickShown(ALL, [], 'b', false)).toEqual(['b'])
    expect(pickShown(ALL, ['a', 'c'], 'c', false)).toEqual(['c'])
  })

  it('adding switches one on or off next to the others', () => {
    expect(pickShown(ALL, ['a'], 'c', true)).toEqual(['a', 'c'])
    expect(pickShown(ALL, ['a', 'c'], 'a', true)).toEqual(['c'])
  })

  it('flips between all and one, so a second click undoes the first', () => {
    const one = pickShown(ALL, [], 'b', true)
    expect(one).toEqual(['b'])
    expect(pickShown(ALL, one, 'b', true)).toEqual([])
    expect(pickShown(ALL, ['a', 'b', 'c'], 'b', true)).toEqual(['b']) // all, saved one by one
  })

  it('every one of them is all again', () => {
    expect(pickShown(ALL, ['a', 'c'], 'b', true)).toEqual([])
  })
})

describe('coming back to the page', () => {
  const left = 1_000_000
  const kept = keepPicked({ ids: ['b'], several: true }, left)
  const fresh = { ids: [], several: false }

  it('keeps the selection for a while, then opens on all with multi-select off', () => {
    expect(openingPick(kept, left)).toEqual({ ids: ['b'], several: true })
    expect(openingPick(kept, left + KEEP_MINUTES * 60_000)).toEqual({ ids: ['b'], several: true })
    expect(openingPick(kept, left + KEEP_MINUTES * 60_000 + 1)).toEqual(fresh)
  })

  it('opens fresh the first time, or when what was kept is unreadable', () => {
    for (const bad of [null, '', 'oops', '{}', '{"ids":["b"]}', '{"ids":"b","at":1000000}']) expect(openingPick(bad, left)).toEqual(fresh)
  })
})
