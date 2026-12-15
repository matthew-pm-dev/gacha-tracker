// All-games figures for the Overview: spending across every game as one daily average.
import { addDays, daysBetween } from '../lib/dates'

export interface GameSpan {
  /** Money spent on the game (minor units, home currency). */
  spent: number
  /** When the game's tracking starts: its "started playing" date or first purchase. */
  start: string | null
}

export interface OverallPerDay {
  /** Day the average counts from. */
  start: string | null
  /** True when the start is the user's own "first played a gacha" date. */
  custom: boolean
  /** The start the app would use on its own: the earliest start of any game. */
  defaultStart: string | null
  days: number
  spent: number
  perDay: number
}

/**
 * Lifetime spending across all games divided by the days since the earliest start (or the
 * user's own start date, e.g. when they first played a gacha for free). An unweighted
 * average: days before a game was picked up still count, as they're part of the user's
 * time playing gacha.
 */
export function overallPerDay(games: GameSpan[], customStart: string | null, today: string): OverallPerDay {
  const starts = games.filter((g) => g.start).map((g) => g.start!)
  const defaultStart = starts.length ? starts.reduce((a, b) => (b < a ? b : a)) : null
  const start = customStart ?? defaultStart
  const spent = games.reduce((s, g) => s + g.spent, 0)
  const days = start ? Math.max(1, daysBetween(start, today) + 1) : 0
  return { start, custom: customStart != null, defaultStart, days, spent, perDay: days ? spent / days : 0 }
}

export interface DatedSpend {
  date: string
  /** Money spent (minor units, home currency). */
  spent: number
}

export interface CurrentRate {
  /** Spend per day across all games over the recent window. */
  perDay: number
  spent: number
  windowStart: string
}

/**
 * What the games currently cost per day: for each game, what was spent in the last
 * `windowDays` days divided by the days it was played in that window (a game picked up
 * a month ago counts over that month, not the whole window), then added up.
 */
export function currentRate(
  games: { start: string | null; purchases: DatedSpend[] }[],
  windowDays: number,
  today: string,
): CurrentRate {
  const windowStart = addDays(today, -(windowDays - 1))
  let perDay = 0
  let spent = 0
  for (const g of games) {
    if (!g.start || g.start > today) continue
    const from = g.start > windowStart ? g.start : windowStart
    const days = daysBetween(from, today) + 1
    const inWindow = g.purchases.filter((p) => p.date >= windowStart && p.date <= today).reduce((s, p) => s + p.spent, 0)
    spent += inWindow
    perDay += inWindow / days
  }
  return { perDay, spent, windowStart }
}
