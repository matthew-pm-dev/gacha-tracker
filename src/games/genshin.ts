import { HOYO_CHANNELS, hoyoTopUps } from './hoyo'
import type { GameConfig } from './types'

export const genshin: GameConfig = {
  id: 'genshin',
  name: 'Genshin Impact',
  shortName: 'Genshin',
  available: true,
  primaryCurrency: 'primogem',
  currencies: [
    { id: 'primogem', name: 'Primogem', value: 1 },
    { id: 'genesis', name: 'Genesis Crystal', value: 1 },
    { id: 'fate', name: 'Intertwined Fate', value: 160 },
  ],
  pullCost: 160,
  pullName: 'Intertwined Fate',
  channels: HOYO_CHANNELS,
  catalog: [
    {
      id: 'welkin',
      name: 'Blessing of the Welkin Moon',
      category: 'subscription',
      price: 679,
      grants: { genesis: 300, primogem: 2700 },
      durationDays: 30,
    },
    {
      id: 'battlepass',
      name: 'Gnostic Hymn',
      category: 'battlepass',
      price: 1349,
      grants: { primogem: 680, fate: 4 },
    },
    ...hoyoTopUps('genesis', [129, 679, 2049, 3899, 6799, 13499]),
  ],
}
