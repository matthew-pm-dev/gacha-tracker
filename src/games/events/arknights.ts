import list from './arknights.json'
import type { EventsConfig, GameEvent } from './types'

// The daily job fills in the events. See "Arknights" in docs/EVENTS.md.

/** By importance; the monthly resets below have the others. */
const ORDER: Record<string, number> = { 'Integrated Strategies': 1, 'Annihilation: rotating map': 4 }

export const arknightsEvents: EventsConfig = {
  sections: [
    { id: 'story', name: 'Main story', shopTag: 'Story' },
    { id: 'limited', name: 'Story events', shopTag: 'Story' },
    { id: 'modes', name: 'Challenge and special modes' },
    { id: 'weekly', name: 'Weekly content' },
    { id: 'seasonal', name: 'Monthly and seasonal content' },
    { id: 'shops', name: 'Shops' },
    { id: 'resin', name: 'Sanity bonuses' },
    { id: 'login', name: 'Log-in rewards' },
    { id: 'web', name: 'Web events' },
  ],
  server: 'Global server',
  serverOffset: -7,
  resets: [
    // Any Monday: the week starts over then, at 04:00 server time.
    { name: 'Annihilation', section: 'weekly', days: 7, from: '2026-12-21T04:00:00-07:00', reward: 'Up to 1,800 Orundum' },
    { name: 'Certificate shop', section: 'shops', day: 1, hour: 4, reward: 'Headhunting Permits restocked' },
    // Monthly since July 2023, before that more often. The day is taken from its seasons, which
    // change on the 16th; not checked in game.
    { name: 'Stationary Security Service', section: 'seasonal', day: 16, hour: 4, order: 3, reward: 'Monthly rewards' },
  ],
  source: { name: 'Arknights Terra Wiki', url: 'https://arknights.wiki.gg/wiki/Event', also: 'the game’s own data' },
  list: (list as GameEvent[]).map((e) => (ORDER[e.name] ? { ...e, order: ORDER[e.name] } : e)),
}
