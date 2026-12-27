import type { EventsConfig, GameEvent, MovedReset } from './types'
import { ZZZ_CYCLES } from './zzz-cycles'
import moved from './zzz-resets.json'
import list from './zzz.json'

// The daily job fills in everything that changes per patch: events, the season, its side mode and
// moved resets. See "ZZZ" in docs/EVENTS.md.

/** Rewards from the game's Polychrome Guide, for events where the job finds none. */
const REWARDS: Record<string, string> = {
  'Auction Tycoon: season missions': '160 Polychromes, cosmetics',
}

/** Any Monday: weekly content starts over then, at 04:00 server time. */
const WEEKLY = { section: 'weekly', days: 7, from: '2026-12-21T04:00:00-05:00' } as const

const SEASON_MISSIONS = ': season missions'
const events = (list as GameEvent[]).map((e) => ({ ...e, reward: e.reward ?? REWARDS[e.name] }))

/** By importance: Operation Bagel's season, its side mode, then the rest by date. */
const seasonalOrder = (e: GameEvent) => (e.name === 'Season commissions' ? 1 : e.name.endsWith(SEASON_MISSIONS) ? 2 : 3)

export const zzzEvents: EventsConfig = {
  sections: [
    { id: 'story', name: 'Main story' },
    { id: 'limited', name: 'In-game limited events' },
    { id: 'endgame', name: 'End game resets' },
    { id: 'weekly', name: 'Weekly content' },
    { id: 'seasonal', name: 'Seasonal content' },
    { id: 'resin', name: 'Bonus drops for Battery Charge' },
    { id: 'login', name: 'Log-in rewards' },
    { id: 'spending', name: 'Spending rewards' },
    { id: 'web', name: 'Web events' },
  ],
  serverOffset: -5,
  patchTime: 'T06:00:00+08:00',
  resets: [
    ...ZZZ_CYCLES.map((c) => ({ ...c, moved: (moved as MovedReset[]).filter((m) => m.name === c.name) })),
    { ...WEEKLY, name: 'Weekly bounty', cardName: 'Bounty: Bagel or Hollow Zero', order: 1, reward: 'Operation Bagel or Hollow Zero' },
    { ...WEEKLY, name: 'Notorious Hunt', order: 2, reward: '3 free boss runs' },
    // A side mode has weekly missions for as long as its season missions run.
    ...events.flatMap((e) =>
      e.name.endsWith(SEASON_MISSIONS) && e.end
        ? [{ ...WEEKLY, name: e.name.replace(SEASON_MISSIONS, ': weekly missions'), series: e.series, order: 3, within: { start: e.start, end: e.end } }]
        : [],
    ),
  ],
  source: { name: 'Zenless Zone Zero Wiki', url: 'https://zenless-zone-zero.fandom.com/wiki/Event' },
  list: events.map((e) => (e.section === 'seasonal' ? { ...e, order: seasonalOrder(e) } : e)),
}
