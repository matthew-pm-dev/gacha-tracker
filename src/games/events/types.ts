/** The Events tab's sections, in the order they're shown. */
export type EventSection = 'limited' | 'endgame' | 'resin' | 'longterm' | 'web'

/** One event, as saved by scripts/events/update.ts. Times carry their UTC offset (America server). */
export interface GameEvent {
  name: string
  section: EventSection
  start: string
  /** Missing while the end isn't known. */
  end?: string
  reward?: string
  /** Web events that are mostly about inviting returning players. */
  lowPriority?: boolean
  link?: string
}

/** An end game mode that starts over on the same day every month, so it needs no fetching. */
export interface MonthlyReset {
  name: string
  day: number
  hour: number
}

export interface EventsConfig {
  /** Hours from UTC of the America server's clock. It has no daylight saving time. */
  serverOffset: number
  resets: MonthlyReset[]
  /** Where the dates come from, credited on the page. */
  source: { name: string; url: string }
  list: GameEvent[]
}
