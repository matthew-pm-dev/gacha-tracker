import { HOYO_CHANNELS, HOYO_PRICE, hoyoTopUps } from './hoyo'
import type { GameConfig } from './types'

export const zzz: GameConfig = {
  id: 'zzz',
  name: 'Zenless Zone Zero',
  shortName: 'ZZZ',
  available: true,
  primaryCurrency: 'polychrome',
  currencies: [
    { id: 'polychrome', name: 'Polychrome', value: 1 },
    { id: 'monochrome', name: 'Monochrome', value: 1 },
    { id: 'master-tape', name: 'Encrypted Master Tape', value: 160 },
  ],
  pullCost: 160,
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
      id: 'bundle-6-pull',
      name: '6-pull bundle',
      category: 'bundle',
      // One-off: hidden from the purchase form unless turned back on in Prices & settings.
      retired: true,
      price: 1199,
      grants: { 'master-tape': 6 },
    },
    {
      id: 'bundle-4-pull',
      name: '4-pull bundle',
      category: 'bundle',
      // One-off: hidden from the purchase form unless turned back on in Prices & settings.
      retired: true,
      price: 679,
      otherPrices: HOYO_PRICE.tier2,
      grants: { 'master-tape': 4 },
    },
    {
      id: 'bundle-1-pull',
      name: '1-pull bundle',
      category: 'bundle',
      // One-off: hidden from the purchase form unless turned back on in Prices & settings.
      retired: true,
      price: 129,
      otherPrices: HOYO_PRICE.tier1,
      grants: { 'master-tape': 1 },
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
    {
      id: 'bundle-skyward',
      name: 'Skyward Exploration',
      category: 'bundle',
      // One-off: hidden from the purchase form unless turned back on in Prices & settings.
      retired: true,
      price: 459,
      grants: { polychrome: 840 },
    },
  ],
}
