import list from './hi3.json'
import type { EventsConfig, GameEvent } from './types'

// The daily job fills in the events. See "HI3" in docs/EVENTS.md.

/** Any Monday: weekly content starts over then, at 04:00 server time. */
const WEEKLY = { section: 'weekly', days: 7, from: '2026-12-21T04:00:00-05:00' } as const

export const hi3Events: EventsConfig = {
  sections: [
    { id: 'limited', name: 'In-game limited events' },
    { id: 'endgame', name: 'End game resets' },
    { id: 'weekly', name: 'Weekly content' },
    { id: 'modes', name: 'Score challenges' },
    { id: 'minor', name: 'Bingo and puzzle events' },
    { id: 'login', name: 'Log-in and free rewards' },
    { id: 'shops', name: 'Limited-time shops' },
    { id: 'spending', name: 'Spending rewards' },
    { id: 'web', name: 'Web events' },
  ],
  serverOffset: -5,
  resets: [
    {
      name: 'Superstring Dimension',
      reward: 'Abyss, twice a week',
      order: 1,
      warn: { soon: 36, last: 12 },
      // The end was seen in game at 21:00; the wiki says 22:00. The earlier one until that's checked.
      rounds: [
        { opens: '2026-12-21T15:00:00-05:00', closes: '2026-12-23T21:00:00-05:00' },
        { opens: '2026-12-25T15:00:00-05:00', closes: '2026-12-27T21:00:00-05:00' },
      ],
    },
    { name: 'Memorial Arena', reward: 'Three bosses a week', order: 2, warn: { soon: 48, last: 18 }, rounds: [{ opens: '2026-12-22T04:00:00-05:00', closes: '2026-12-28T04:00:00-05:00' }] },
    // Opens some hours after the reset; the hour isn't known.
    { ...WEEKLY, name: 'Elysian Realm', order: 1, reward: 'Weekly Crystals' },
    { ...WEEKLY, name: 'Universal Mirage', order: 2, reward: '10 entries' },
  ],
  source: { name: 'Honkai Impact 3 Wiki', url: 'https://honkaiimpact3.fandom.com/wiki/Category:Events', also: 'the official patch notes' },
  list: list as GameEvent[],
}
