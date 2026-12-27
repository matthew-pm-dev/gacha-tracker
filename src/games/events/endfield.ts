import list from './endfield.json'
import type { EventsConfig, GameEvent } from './types'

// The daily job fills in everything that changes per patch. See "Endfield" in docs/EVENTS.md.

export const endfieldEvents: EventsConfig = {
  sections: [
    { id: 'story', name: 'Main story' },
    { id: 'limited', name: 'In-game limited events' },
    { id: 'endgame', name: 'End game' },
    { id: 'weekly', name: 'Weekly content' },
    { id: 'resin', name: 'Sanity bonuses' },
    { id: 'login', name: 'Log-in rewards' },
    { id: 'spending', name: 'Spending rewards' },
    { id: 'web', name: 'Web events' },
  ],
  serverOffset: -5,
  patchTime: 'T22:00:00Z',
  // Any Monday: the week starts over then, at 04:00 server time.
  resets: [{ name: 'Weekly Routine', section: 'weekly', days: 7, from: '2026-12-21T04:00:00-05:00', reward: '500 Oroberyl, 100 Arsenal Tickets' }],
  source: { name: 'Endfield Talos Wiki', url: 'https://endfield.wiki.gg/wiki/Event', also: 'official patch notes' },
  list: list as GameEvent[],
}
