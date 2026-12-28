import type { CycleReset, EventsConfig, GameEvent, TaskSeries } from './types'
import list from './genshin.json'
import tasks from './genshin-tasks.json'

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
    // Permanent, one task a week. A patch opens on a Wednesday: that week counts from its Monday.
    ...(tasks as TaskSeries[]).map((s): CycleReset => ({ name: s.name, cardName: s.cardName, section: 'weekly', days: 7, from: s.parts[0].from, within: { start: s.start }, reward: s.note, parts: s.parts })),
  ],
  source: { name: 'Genshin Impact Wiki', url: 'https://genshin-impact.fandom.com/wiki/Event' },
  list: list as GameEvent[],
}
