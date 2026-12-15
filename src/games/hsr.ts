import { HOYO_CHANNELS, HOYO_PRICE, hoyoTopUps } from './hoyo'
import type { GameConfig } from './types'

// Same store structure as Genshin. CAD prices assumed to match Genshin's; editable on the Prices page.
export const hsr: GameConfig = {
  id: 'hsr',
  name: 'Honkai: Star Rail',
  shortName: 'HSR',
  available: true,
  primaryCurrency: 'jade',
  currencies: [
    { id: 'jade', name: 'Stellar Jade', value: 1 },
    { id: 'oneiric', name: 'Oneiric Shard', value: 1 },
    { id: 'special-pass', name: 'Star Rail Special Pass', value: 160 },
  ],
  pullCost: 160,
  bank: {
    currencies: [
      { id: 'special-pass', name: 'Star Rail Special Pass' },
      { id: 'jade', name: 'Stellar Jade' },
      { id: 'oneiric', name: 'Oneiric Shard' },
      { id: 'starlight', name: 'Undying Starlight' },
    ],
    groups: [
      {
        id: 'limited',
        name: 'Warps',
        unit: 'Stellar Jade',
        cost: 160,
        sources: [
          { id: 'special-pass', value: 160 },
          { id: 'jade', value: 1 },
          { id: 'oneiric', value: 1 },
          // 20 Undying Starlight per Special Pass in the shop.
          { id: 'starlight', value: 8, separate: true },
        ],
      },
    ],
  },
  pullName: 'Star Rail Special Pass',
  channels: HOYO_CHANNELS,
  catalog: [
    {
      id: 'express-pass',
      name: 'Express Supply Pass',
      category: 'subscription',
      price: 679,
      otherPrices: HOYO_PRICE.monthly,
      promoBase: 300,
      grants: { oneiric: 300, jade: 2700 },
      durationDays: 30,
    },
    {
      id: 'battlepass',
      name: 'Nameless Glory',
      category: 'battlepass',
      price: 1349,
      otherPrices: HOYO_PRICE.battlepass,
      promoBase: 680,
      grants: { jade: 680, 'special-pass': 4 },
    },
    {
      id: 'battlepass-premium',
      name: 'Nameless Medal',
      category: 'battlepass',
      price: 2699,
      otherPrices: HOYO_PRICE.battlepassPremium,
      grants: { jade: 680, 'special-pass': 4 },
    },
    ...hoyoTopUps('oneiric', [129, 679, 2049, 3899, 6799, 13499]),
  ],
}
