import { describe, expect, it } from 'vitest'
import { overallPerDay } from './overall'

describe('overallPerDay', () => {
  const games = [
    { spent: 100_00, start: '2026-01-01' },
    { spent: 50_00, start: '2026-01-06' }, // picked up later: still counted over the whole span
    { spent: 0, start: null }, // never played
  ]

  it('averages all spending over the days since the earliest start', () => {
    const r = overallPerDay(games, null, '2026-01-10')
    expect(r).toMatchObject({ start: '2026-01-01', defaultStart: '2026-01-01', custom: false, days: 10, spent: 150_00 })
    expect(r.perDay).toBe(15_00)
  })

  it('uses the user’s own start date (e.g. free-to-play time before the first purchase)', () => {
    const r = overallPerDay(games, '2025-12-02', '2026-01-10')
    expect(r).toMatchObject({ start: '2025-12-02', defaultStart: '2026-01-01', custom: true, days: 40 })
    expect(r.perDay).toBe(3_75)
  })

  it('is empty with no games started', () => {
    expect(overallPerDay([{ spent: 0, start: null }], null, '2026-01-10')).toMatchObject({ start: null, days: 0, perDay: 0 })
  })
})
