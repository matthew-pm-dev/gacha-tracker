import { zzzEvents } from './events/zzz'
import { zzzGear } from './gear/zzz'
import { HOYO_CHANNELS, HOYO_PRICE, hoyoBannerTypes, hoyoNotice, hoyoTopUps } from './hoyo'
import type { GameConfig } from './types'

export const zzz: GameConfig = {
  id: 'zzz',
  name: 'Zenless Zone Zero',
  gear: zzzGear,
  shortName: 'ZZZ',
  notice: hoyoNotice('Zenless Zone Zero', 'https://www.hoyolab.com/article/30075725'),
  available: true,
  primaryCurrency: 'polychrome',
  currencies: [
    { id: 'polychrome', name: 'Polychrome', value: 1 },
    { id: 'monochrome', name: 'Monochrome', value: 1 },
    { id: 'master-tape', name: 'Encrypted Master Tape', value: 160 },
  ],
  pullCost: 160,
  events: zzzEvents,
  bank: {
    currencies: [
      { id: 'tape', name: 'Encrypted Master Tape' },
      { id: 'polychrome', name: 'Polychrome' },
      { id: 'monochrome', name: 'Monochrome Film' },
      { id: 'residual', name: 'Residual Signal' },
    ],
    groups: [
      {
        id: 'limited',
        name: 'Signal Searches',
        unit: 'Polychrome',
        cost: 160,
        sources: [
          { id: 'tape', value: 160 },
          { id: 'polychrome', value: 1 },
          { id: 'monochrome', value: 1 },
          // 20 Residual Signals per Encrypted Master Tape in the shop.
          { id: 'residual', value: 8, separate: true },
        ],
      },
    ],
  },
  pulls: {
    // Without the surname for good: it made the name hard to read.
    displayNames: { 'Orphie Magnusson and Magus': 'Orphie & Magus' },
    rarities: [4, 3, 2],
    rarityNames: { 4: 'S', 3: 'A', 2: 'B' },
    kinds: {
      character: { name: 'Agent', dupe: { prefix: 'M', start: 0, max: 6 } },
      weapon: { name: 'W-Engine', dupe: { prefix: 'W', start: 1, max: 5 } },
    },
    bannerTypes: [
      ...hoyoBannerTypes(
        { character: 'Exclusive Channel', weapon: 'W-Engine Channel', standard: 'Stable Channel' },
        { character: 0.094, weapon: 0.15, standard: 0.094 },
      ),
      // Reruns of three at a time, the player picks one. Pity and guarantee are their own, shared with later ones of the same kind only.
      { id: 'rescreening', name: 'Exclusive Rescreening', kind: 'character', hardPity: 90, softPity: 74, rateUp: 0.5, guarantee: true, firstSure: true, sideline: 'running', splitFrom: 'character', rates: { mid: 0.094, midEvery: 10 } },
      { id: 'reverberation', name: 'W-Engine Reverberation', kind: 'weapon', hardPity: 80, softPity: 65, rateUp: 0.75, guarantee: true, firstSure: true, sideline: 'running', splitFrom: 'weapon', rates: { mid: 0.15, midEvery: 10 } },
    ],
  },
  pullName: 'Master Tape',
  channels: HOYO_CHANNELS,
  catalog: [
    {
      id: 'membership',
      name: 'Inter-Knot Membership',
      category: 'subscription',
      price: 679,
      otherPrices: HOYO_PRICE.monthly,
      promoBase: 300,
      grants: { monochrome: 300, polychrome: 2700 },
      durationDays: 30,
    },
    {
      id: 'battlepass',
      name: 'New Eridu City Fund',
      category: 'battlepass',
      price: 1299,
      otherPrices: HOYO_PRICE.battlepass,
      promoBase: 680,
      grants: { polychrome: 680, 'master-tape': 5 },
    },
    {
      id: 'battlepass-premium',
      name: 'New Eridu City Fund (Premium)',
      category: 'battlepass',
      price: 2499,
      otherPrices: HOYO_PRICE.battlepassPremium,
      grants: { polychrome: 888, 'master-tape': 5 },
    },
    ...hoyoTopUps('monochrome', [129, 679, 1999, 3899, 6799, 12999]),
    {
      id: 'bundle-10-pull',
      name: '10-pull bundle',
      category: 'bundle',
      price: 1999,
      otherPrices: HOYO_PRICE.tier3,
      grants: { 'master-tape': 10 },
    },
    {
      id: 'bundle-660-poly',
      name: '660 Polychrome bundle',
      category: 'bundle',
      price: 399,
      grants: { polychrome: 660 },
    },
    {
      id: 'bundle-7-day-ticket',
      name: '7-day 1000 Polychrome ticket',
      category: 'bundle',
      price: 519,
      grants: { polychrome: 1000 },
    },
  ],
}
