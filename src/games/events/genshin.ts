import type { EventsConfig, GameEvent } from './types'
import list from './genshin.json'

export const genshinEvents: EventsConfig = {
  sections: [
    { id: 'limited', name: 'In-game limited events' },
    { id: 'endgame', name: 'End game resets' },
    { id: 'resin', name: 'Bonus rewards for resin' },
    { id: 'longterm', name: 'Long-term bonus rewards' },
    { id: 'web', name: 'Web events' },
  ],
  serverOffset: -5,
  resets: [
    { name: 'Spiral Abyss', day: 16, hour: 4 },
    { name: 'Imaginarium Theater', day: 1, hour: 4 },
  ],
  source: { name: 'Genshin Impact Wiki', url: 'https://genshin-impact.fandom.com/wiki/Event' },
  list: list as GameEvent[],
}
