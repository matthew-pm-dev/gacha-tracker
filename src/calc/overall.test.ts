import { describe, expect, it } from 'vitest'
import { currentRate, overallPerDay } from './overall'

describe('overallPerDay', () => {
  const games = [
    { spent: 100_00, started: '2025-12-27', first: '2026-01-01' },
    { spent: 50_00, started: null, first: '2026-01-06' }, // picked up later: still counted over the whole span
    { spent: 0, started: null, first: null }, // never played
  ]

  it('counts from the earliest started-playing date by default', () => {
    const r = overallPerDay(games, null, true, '2026-01-10')
    expect(r).toMatchObject({ start: '2025-12-27', usingStarted: true, started: '2025-12-27', firstPurchase: '2026-01-01', days: 15, spent: 150_00 })
    expect(r.perDay).toBe(10_00)
  })

  it('or from the earliest first purchase', () => {
    const r = overallPerDay(games, null, false, '2026-01-10')
    expect(r).toMatchObject({ start: '2026-01-01', usingStarted: false, days: 10 })
    expect(r.perDay).toBe(15_00)
  })

  it('uses the user’s own start date (e.g. free-to-play time before any game they track)', () => {
    const r = overallPerDay(games, '2025-12-02', true, '2026-01-10')
    expect(r).toMatchObject({ start: '2025-12-02', custom: true, days: 40 })
    expect(r.perDay).toBe(3_75)
  })

  it('falls back to the first purchase when no started date is set, and never starts after it', () => {
    const noStart = games.map((g) => ({ ...g, started: null }))
    expect(overallPerDay(noStart, null, true, '2026-01-10')).toMatchObject({ start: '2026-01-01', usingStarted: false })
    expect(overallPerDay(games, '2026-01-05', true, '2026-01-10')).toMatchObject({ start: '2026-01-01' })
  })

  it('is empty with no games started', () => {
    expect(overallPerDay([{ spent: 0, started: null, first: null }], null, true, '2026-01-10')).toMatchObject({ start: null, days: 0, perDay: 0 })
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
