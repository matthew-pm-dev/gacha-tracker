// All-games figures for the Overview: spending across every game as one daily average.
import { addDays, daysBetween } from '../lib/dates'

export interface GameSpan {
  /** Money spent on the game (minor units, home currency). */
  spent: number
  /** When the user started playing the game, if set. */
  started: string | null
  /** First purchase in the game, if any. */
  first: string | null
}

export interface OverallPerDay {
  /** Day the average counts from. */
  start: string | null
  /** Counting from when the user started playing (not the first purchase). */
  usingStarted: boolean
  /** When the user started playing gacha: their own date, else the earliest game's started date. */
  started: string | null
  /** True when `started` is the user's own date rather than a game's. */
  custom: boolean
  /** Earliest first purchase in any game. */
  firstPurchase: string | null
  days: number
  spent: number
  perDay: number
}

const earliest = (dates: (string | null)[]): string | null => dates.filter((d): d is string => !!d).sort()[0] ?? null

/**
 * Lifetime spending across all games divided by the days since the user started playing
 * gacha (their own date, else the earliest game's started-playing date, else the earliest
 * of those and the first purchases) or, if chosen, since the earliest first purchase.
 * An unweighted average: days before a game was picked up still count, as they're part of
 * the user's time playing gacha.
 */
export function overallPerDay(games: GameSpan[], customStart: string | null, useStarted: boolean, today: string): OverallPerDay {
  const firstPurchase = earliest(games.map((g) => g.first))
  const started = customStart ?? earliest(games.map((g) => g.started))
  const usingStarted = useStarted && started != null
  // A game's purchase before every started date still counts from that purchase.
  const start = usingStarted ? earliest([started, firstPurchase]) : firstPurchase
  const spent = games.reduce((s, g) => s + g.spent, 0)
  const days = start ? Math.max(1, daysBetween(start, today) + 1) : 0
  return { start, usingStarted, started, custom: customStart != null, firstPurchase, days, spent, perDay: days ? spent / days : 0 }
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

/** The Overview's recent-rate periods, in days. */
export const RATE_PERIODS: [number, string][] = [
  [30, '1 month'],
  [91, '3 months'],
  [182, '6 months'],
  [365, '1 year'],
]
