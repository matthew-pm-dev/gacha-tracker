import { describe, expect, it } from 'vitest'
import { foundPiece, leftPiece, NEW_SEARCH, openSlot, wornPiece } from './equipping'

const found = foundPiece(openSlot(NEW_SEARCH, 'flower'), 'flower')

describe('a match that was not put on', () => {
  it('counts as done until another slot is opened', () => {
    const left = leftPiece(found, 'flower')
    expect([left.found.flower, left.missed]).toEqual(['found', []])
    const on = openSlot(left, 'sands')
    expect([on.found.flower, on.missed, on.open]).toEqual([undefined, ['flower'], 'sands'])
  })
  it('is noticed too when the next slot was read first', () => {
    const next = openSlot(found, 'sands')
    expect(next.found.flower).toBe('found')
    expect(leftPiece(next, 'flower').missed).toEqual(['flower'])
  })
  it('is noticed when the next match comes straight after', () => {
    const next = foundPiece(openSlot(found, 'sands'), 'sands')
    const after = leftPiece(next, 'flower')
    expect([after.missed, after.found.sands]).toEqual([['flower'], 'found'])
  })
  it('is fine again once it is found or worn', () => {
    const missed = openSlot(leftPiece(found, 'flower'), 'sands')
    expect(foundPiece(openSlot(missed, 'flower'), 'flower').missed).toEqual([])
    expect(wornPiece(missed, 'flower', false)).toMatchObject({ found: { flower: 'already on' }, missed: [] })
  })
})

it('says nothing about pieces that are worn, or slots that stay open', () => {
  const worn = wornPiece(found, 'flower', true)
  expect(openSlot(leftPiece(worn, 'flower'), 'sands')).toMatchObject({ found: { flower: 'equipped' }, missed: [] })
  // A question from the game covers the panel for a moment, then the piece is back and gets put on.
  expect(openSlot(wornPiece(leftPiece(found, 'flower'), 'flower', true), 'sands').missed).toEqual([])
  // Its button couldn't be read at the end: no guessing.
  expect(openSlot(found, 'sands')).toMatchObject({ found: { flower: 'found' }, missed: [] })
  // Seen as worn only after "Go back!".
  expect(wornPiece({ ...found, found: {}, passed: 'flower' }, 'flower', true)).toMatchObject({ found: { flower: 'equipped' }, passed: null })
})
