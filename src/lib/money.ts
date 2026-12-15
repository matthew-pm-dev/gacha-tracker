// Money is always stored as integer minor units (cents for CAD/USD, yen for JPY)
// plus a currency code, so sums never drift from floating-point rounding.

export const CURRENCIES = ['CAD', 'JPY', 'USD'] as const
export type CurrencyCode = (typeof CURRENCIES)[number]

/** The user's home currency. All spend stats are in this currency. */
export const HOME_CURRENCY: CurrencyCode = 'CAD'

const DECIMALS: Record<CurrencyCode, number> = { CAD: 2, USD: 2, JPY: 0 }

export function decimals(currency: CurrencyCode): number {
  return DECIMALS[currency]
}

/** Convert a typed decimal amount (e.g. "6.79") to minor units. Returns null if invalid. */
export function parseAmount(input: string, currency: CurrencyCode): number | null {
  const cleaned = input.replace(/[\s,$¥]/g, '')
  if (cleaned === '') return null
  if (!/^\d*\.?\d*$/.test(cleaned)) return null
  const value = Number(cleaned)
  if (!Number.isFinite(value)) return null
  return Math.round(value * 10 ** decimals(currency))
}

/** Minor units → plain decimal string for an input field ("6.79", "610"). */
export function toInputString(minor: number, currency: CurrencyCode): string {
  const d = decimals(currency)
  return (minor / 10 ** d).toFixed(d)
}

const formatters = new Map<CurrencyCode, Intl.NumberFormat>()

/** Minor units → display string ("$6.79", "¥610"). */
export function formatMoney(minor: number, currency: CurrencyCode = HOME_CURRENCY): string {
  let f = formatters.get(currency)
  if (!f) {
    f = new Intl.NumberFormat('en-CA', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: decimals(currency),
      maximumFractionDigits: decimals(currency),
    })
    formatters.set(currency, f)
  }
  return f.format(minor / 10 ** decimals(currency))
}

/**
 * Convert minor units between currencies.
 * `rate` is how many units of `to` one unit of `from` buys (e.g. JPY→CAD ≈ 0.0086).
 */
export function convert(minor: number, from: CurrencyCode, to: CurrencyCode, rate: number): number {
  if (from === to) return minor
  const major = minor / 10 ** decimals(from)
  return Math.round(major * rate * 10 ** decimals(to))
}

/**
 * Split `total` into integer parts proportional to `weights`, with parts summing
 * exactly to `total` (largest-remainder method). Equal split if all weights are 0.
 */
export function allocate(total: number, weights: number[]): number[] {
  if (weights.length === 0) return []
  const sum = weights.reduce((a, b) => a + b, 0)
  const w = sum > 0 ? weights : weights.map(() => 1)
  const wSum = sum > 0 ? sum : weights.length
  const raw = w.map((x) => (total * x) / wSum)
  const parts = raw.map(Math.floor)
  let remainder = total - parts.reduce((a, b) => a + b, 0)
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (let k = 0; remainder > 0; k = (k + 1) % order.length, remainder--) {
    parts[order[k].i]++
  }
  return parts
}

export function formatPercent(ratio: number, digits = 1): string {
  if (!Number.isFinite(ratio)) return '—'
  return `${(ratio * 100).toFixed(digits)}%`
}
