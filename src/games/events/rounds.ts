import type { CycleReset } from './types.ts'

/** One announced round of an end game mode, saved by scripts/events/. */
export interface Round {
  name: string
  start: string
  end: string
}

const DAY = 86_400_000

/**
 * A mode's cycle, counted from the end of its last announced round, so a shortened round shifts the
 * ones after it. Earlier rounds that weren't on that schedule keep their real start.
 */
export function cycleFromRounds(name: string, days: number, rounds: Round[], firstStart?: string): Pick<CycleReset, 'name' | 'days' | 'from' | 'moved'> | undefined {
  const own = rounds.filter((r) => r.name === name).sort((a, b) => Date.parse(b.start) - Date.parse(a.start))
  const from = own[0]?.end ?? firstStart
  if (!from) return undefined
  const moved = own.flatMap((r, i) => {
    const due = Date.parse(from) - (i + 1) * days * DAY
    return due === Date.parse(r.start) ? [] : [{ name, from: new Date(due).toISOString(), to: r.start }]
  })
  return { name, days, from, moved }
}
