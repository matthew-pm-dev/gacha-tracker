// Dates are stored as local calendar dates ("YYYY-MM-DD"), never as timestamps,
// so a purchase never shifts a day because of time zones.

export function todayISO(): string {
  return toISODate(new Date())
}

export function toISODate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parse(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parse(b) - parse(a)) / 86_400_000)
}

export function addDays(iso: string, days: number): string {
  const d = new Date(parse(iso) + days * 86_400_000)
  return d.toISOString().slice(0, 10)
}

/** The Monday of the week a date falls in (weekly shop resets). */
export function weekStart(iso: string): string {
  const day = new Date(parse(iso)).getUTCDay() // 0 = Sunday
  return addDays(iso, -((day + 6) % 7))
}

/** "2026-03" for grouping by month. */
export function monthKey(iso: string): string {
  return iso.slice(0, 7)
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatMonth(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-CA', { year: 'numeric', month: 'short' })
}
