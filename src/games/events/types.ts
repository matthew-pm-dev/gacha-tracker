export type EventSection = 'limited' | 'modes' | 'endgame' | 'weekly' | 'seasonal' | 'resin' | 'longterm' | 'login' | 'spending' | 'web'

/** One event, as saved by scripts/events/update.ts. Times carry their UTC offset. */
export interface GameEvent {
  name: string
  section: EventSection
  start: string
  /** Missing while the end isn't known. */
  end?: string
  reward?: string
  /** A small label after the name, like "Rerun". */
  tag?: string
  /** Web events that are mostly about inviting returning players. */
  lowPriority?: boolean
  link?: string
  /** What "always ignore" covers, when that isn't just later events with the same name. */
  series?: string
  /** Place in its section, for sections ordered by importance; lower is higher up. */
  order?: number
  /** Number of phases the user can keep track of. */
  phases?: number
  /** A shop for the event's rewards that closes later than the event itself. */
  shop?: { name: string; end: string }
}

/** Something that starts over on the same day every month, in the end game section unless it says otherwise. */
export interface MonthlyReset extends Pick<GameEvent, 'name' | 'reward' | 'series' | 'order'> {
  section?: EventSection
  day: number
  hour: number
}

/** A reset that was brought forward or put off. The ones after it stay on schedule. */
export interface MovedReset {
  name: string
  /** When it was due. */
  from: string
  to: string
}

/** Something that starts over every so many days, in the end game section unless it says otherwise. */
export interface CycleReset extends Pick<GameEvent, 'name' | 'reward' | 'series' | 'order'> {
  section?: EventSection
  days: number
  /** The start of any one round; the others are counted from it. */
  from: string
  /** Only runs inside this period. The last round is cut short when it ends. */
  within?: { start?: string; end?: string }
  moved?: MovedReset[]
}

export interface EventsConfig {
  /** The sections the game has, in the order they're shown. */
  sections: { id: EventSection; name: string }[]
  /** Whose dates these are, if not the America server's. */
  server?: string
  /** Hours from UTC of the server's clock. It has no daylight saving time. */
  serverOffset: number
  resets: (MonthlyReset | CycleReset)[]
  /** Where the dates come from, credited on the page. */
  source: { name: string; url: string; /** The other source; in-game notices unless it says otherwise. */ also?: string }
  list: GameEvent[]
}
