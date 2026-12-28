import type { EventsConfig, GameEvent } from './types'
import list from './genshin.json'

export const genshinEvents: EventsConfig = {
  sections: [
    { id: 'story', name: 'Main story' },
    { id: 'limited', name: 'In-game limited events' },
    { id: 'endgame', name: 'End game resets' },
    { id: 'weekly', name: 'Weekly content' },
    { id: 'resin', name: 'Bonus rewards for resin' },
    { id: 'longterm', name: 'Long-term bonus rewards' },
    { id: 'web', name: 'Web events' },
  ],
  serverOffset: -5,
  patchTime: 'T06:00:00+08:00',
  resets: [
    { name: 'Spiral Abyss', day: 16, hour: 4 },
    { name: 'Imaginarium Theater', day: 1, hour: 4 },
    // From any Monday, 04:00 server time.
    { name: 'Weekly bosses', section: 'weekly', days: 7, from: '2026-12-21T04:00:00-05:00', reward: '3 boss runs for 30 resin each' },
    // Permanent, one task a week. Part III opened with 7.3, on a Wednesday: that week counts from its Monday. Add a part when a new one comes.
    {
      name: 'Secret Tsarist Assignment',
      section: 'weekly',
      days: 7,
      from: '2026-12-14T04:00:00-05:00',
      within: { start: '2026-12-16T06:00:00+08:00' },
      reward: 'Weapon appearance and namecard for finishing the part',
      parts: [{ name: 'Part III', from: '2026-12-14T04:00:00-05:00', tasks: 6 }],
    },
  ],
  source: { name: 'Genshin Impact Wiki', url: 'https://genshin-impact.fandom.com/wiki/Event' },
  list: list as GameEvent[],
}
