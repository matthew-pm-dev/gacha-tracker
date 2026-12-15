import { db } from '../db/db'
import { todayISO } from './dates'
import type { CurrencyCode } from './money'

// Exchange rates from Frankfurter (European Central Bank reference rates).
// Free, no API key, allows browser requests, and has historical rates by date.
const API = 'https://api.frankfurter.dev/v1'

export interface FxRate {
  rate: number
  /** The date the rate is actually from (ECB publishes on business days only). */
  rateDate: string
}

/** Rate for converting `from` → `to` on `date`, cached in IndexedDB. Throws if offline and not cached. */
export async function getRate(date: string, from: CurrencyCode, to: CurrencyCode): Promise<FxRate> {
  if (from === to) return { rate: 1, rateDate: date }
  const isPast = date < todayISO()
  const key = `${date}:${from}:${to}`
  const cached = await db.fxRates.get(key)
  // Past dates never change; today's rate may update during the day, so refresh after 6 hours.
  if (cached && (isPast || Date.now() - Date.parse(cached.fetchedAt) < 6 * 3600_000)) {
    return { rate: cached.rate, rateDate: cached.rateDate }
  }
  const path = isPast ? date : 'latest'
  const res = await fetch(`${API}/${path}?base=${from}&symbols=${to}`)
  if (!res.ok) throw new Error(`Exchange rate request failed (${res.status})`)
  const body = (await res.json()) as { date: string; rates: Record<string, number> }
  const rate = body.rates[to]
  if (typeof rate !== 'number') throw new Error(`No ${from}→${to} rate for ${date}`)
  await db.fxRates.put({ key, rate, rateDate: body.date, fetchedAt: new Date().toISOString() })
  return { rate, rateDate: body.date }
}
