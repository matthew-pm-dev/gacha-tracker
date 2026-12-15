import { describe, expect, it } from 'vitest'
import { currentRate, overallPerDay } from './overall'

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

describe('currentRate', () => {
  it('adds each game’s recent spend per day, counting a new game only from its start', () => {
    const r = currentRate(
      [
        // old game: $560 in the last 30 days (Jan 1 is the window's first day)
        { start: '2025-01-01', purchases: [{ date: '2026-01-01', spent: 500_00 }, { date: '2025-12-31', spent: 999_00 }, { date: '2026-01-15', spent: 60_00 }] },
        // picked up 10 days ago: $20 over its 10 days
        { start: '2026-01-21', purchases: [{ date: '2026-01-21', spent: 20_00 }] },
        { start: null, purchases: [] },
      ],
      30,
      '2026-01-30',
    )
    expect(r.windowStart).toBe('2026-01-01')
    expect(r.spent).toBe(580_00)
    expect(r.perDay).toBeCloseTo(560_00 / 30 + 20_00 / 10)
  })
})
