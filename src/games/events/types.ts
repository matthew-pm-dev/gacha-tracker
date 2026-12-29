export type EventSection = 'story' | 'limited' | 'modes' | 'minor' | 'shops' | 'endgame' | 'weekly' | 'seasonal' | 'resin' | 'longterm' | 'login' | 'spending' | 'web' | 'custom'

/** One event, as saved by scripts/events/update.ts. Times carry their UTC offset. */
export interface GameEvent {
  name: string
  /** Its name on the Overview, where `reward` isn't shown, if `name` doesn't say enough by itself. */
  cardName?: string
  section: EventSection
  start: string
  /** Announced without a date: `start` is only the patch's. */
  startUnknown?: boolean
  /** Missing while the end isn't known. */
  end?: string
  /** Nothing goes away at `end`, that's only when the patch is over: a story quest without a deadline. */
  stays?: boolean
  reward?: string
  /** A small label after the name, like "Rerun". */
  tag?: string
  /** Web events that are mostly about inviting returning players. */
  lowPriority?: boolean
  link?: string
  /** What "always ignore" covers, when that isn't just later events with the same name. */
  series?: string
  /** One of a series of rounds that follow each other: of those still to come, only the next one is listed. */
  nextOnly?: boolean
  /** Place in its section, for sections ordered by importance; lower is higher up. */
  order?: number
  /** Number of phases the user can keep track of. */
  phases?: number
  /** A shop for the event's rewards that closes later than the event itself. */
  shop?: { name: string; end: string }
  /** An entry the user added, not from the saved list. */
  custom?: CustomInfo
  /** The user wants it on the Overview, whatever the rules there say. */
  pinned?: boolean
  /** The user's own entry about this event, merged into it. */
  own?: { id: string; note?: string; overview: boolean }
}

export interface CustomInfo {
  id: string
  /** On the Overview: always while it runs, never, or by the same rules as the event it's part of. */
  overview: boolean | 'event'
  /** "every 7 days" */
  repeats?: string
  /** The end is a guess, like a patch day that isn't announced yet. */
  estimated?: boolean
  /** The run of the listed event it belongs to: shown right under that. */
  under?: { name: string; start: string }
}

/** An event with what's otherwise only worked out for resets. */
export type ListedEvent = GameEvent & {
  /** Starts over at its end. */
  resets?: boolean
  /** Closed for a while after its end, then opens again. */
  round?: boolean
  /** For something with one task a week: which one this week's is. */
  progress?: TaskProgress
} & Pick<WeeklyRounds, 'warn'>

/** Tasks that open one a week, and never expire: miss a week and you're a task behind until you catch up after the last one. */
export interface TaskPart {
  name: string
  /** The reset that starts the week its first task opens in. */
  from: string
  tasks: number
  /** The number of tasks isn't known yet. */
  guess?: boolean
  /** For finishing the part. */
  reward?: string
}

/** One entry of genshin-tasks.json. */
export interface TaskSeries {
  name: string
  cardName?: string
  /** When its first part came out. */
  start: string
  note?: string
  /** The wiki page with its tasks, for the updater. */
  page?: string
  /** Found by its wording alone: the job asks for a look until this is taken out. */
  check?: boolean
  parts: TaskPart[]
}

/** Where the user said they are: this was their task in the week starting at `week`. One past the last means all done. */
export interface TaskPlace {
  part: string
  task: number
  week: string
}

export interface TaskProgress {
  part: string
  tasks: number
  /** This week's task, from 1. */
  task: number
  /** Tasks done in this part, this week's included once it's marked. */
  done: number
  /** Nobody said so: the user is only taken to have kept up. */
  assumed: boolean
  /** The number of tasks isn't known yet. */
  guess?: boolean
}

type ResetInfo = Pick<GameEvent, 'name' | 'cardName' | 'reward' | 'series' | 'order' | 'own' | 'pinned'>

/** Something that starts over on the same day every month, in the end game section unless it says otherwise. */
export interface MonthlyReset extends ResetInfo {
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
export interface CycleReset extends ResetInfo {
  section?: EventSection
  days: number
  /** The start of any one round; the others are counted from it. */
  from: string
  /** Only runs inside this period. The last round is cut short when it ends. */
  within?: { start?: string; end?: string }
  moved?: MovedReset[]
  /** One task a week, in parts that follow each other. Hidden once the last one is done, until another part opens. */
  parts?: TaskPart[]
  /** Where the user said they are in those. */
  place?: TaskPlace
}

/** Something open at the same times every week and closed in between, in the end game section unless it says otherwise. */
export interface WeeklyRounds extends ResetInfo {
  section?: EventSection
  /** Each round of any one week; the other weeks are counted from it. */
  rounds: { opens: string; closes: string }[]
  /** Hours before the end that it turns orange and red, for rounds too short for the usual 3 days and 1 day. */
  warn?: { soon: number; last: number }
}

export interface EventsConfig {
  /** The sections the game has, in the order they're shown. */
  /** `shopTag`: the label on an event's shop once it moves to the shops section, in place of the event's own. */
  sections: { id: EventSection; name: string; shopTag?: string }[]
  /** Whose dates these are, if not the America server's. */
  server?: string
  /** Hours from UTC of the server's clock. It has no daylight saving time. */
  serverOffset: number
  resets: (MonthlyReset | CycleReset | WeeklyRounds)[]
  /** Where the dates come from, credited on the page. */
  source: { name: string; url: string; /** The other source; in-game notices unless it says otherwise. */ also?: string }
  /** When a patch goes live on its date in versions.ts, as the end of an ISO time. Missing if the game has no versions. */
  patchTime?: string
  list: ListedEvent[]
}
