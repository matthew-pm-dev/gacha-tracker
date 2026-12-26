import { arknightsEvents } from './events/arknights'
import { arknightsRecruit } from './recruit/arknights'
import type { GameConfig } from './types'

// Arknights (global). Work in progress: only the Monthly Card for now; the shop is much
// bigger and will be filled in once the user knows it.
// - No official web top-up: in game, or third-party sites that buy in game for you.
// - Global prices are in USD everywhere, so the CAD list price is converted from USD at
//   the purchase date's exchange rate. (Check the real CAD charge later; see PLAN.md.)
// - 1 Originite Prime = 180 Orundum; one pull = 600 Orundum.

export const arknights: GameConfig = {
  id: 'arknights',
  name: 'Arknights',
  shortName: 'Arknights',
  available: true,
  wip: true,
  primaryCurrency: 'orundum',
  currencies: [
    { id: 'orundum', name: 'Orundum', value: 1 },
    { id: 'originite', name: 'Originite Prime', value: 180 },
    { id: 'permit', name: 'Headhunting Permit', value: 600 },
  ],
  pullCost: 600,
  bank: {
    currencies: [
      { id: 'orundum', name: 'Orundum' },
      { id: 'permit', name: 'Headhunting Permit' },
      { id: 'ten-permit', name: '10-roll Headhunting Permit' },
      { id: 'originite', name: 'Originite Prime' },
    ],
    groups: [
      {
        id: 'headhunting',
        name: 'Headhunting pulls',
        unit: 'Orundum',
        cost: 600,
        sources: [
          { id: 'permit', value: 600 },
          { id: 'ten-permit', value: 6000 },
          { id: 'orundum', value: 1 },
          { id: 'originite', value: 180, extra: true },
        ],
      },
    ],
    extraLabel: 'from Originite Prime',
    extraNote: 'The extra is only if you convert your Originite Prime (180 Orundum each), which is also used for skins and sanity.',
  },
  pullName: 'Headhunting Permit',
  events: arknightsEvents,
  utilities: { recruit: arknightsRecruit },
  listCurrency: 'USD',
  channels: [
    { id: 'ingame', name: 'In-game purchase', defaultCurrency: 'CAD', official: true },
    // Third-party sites log in to the account and buy in game on the user's behalf.
    { id: 'lootbar', name: 'Lootbar', defaultCurrency: 'CAD' },
    { id: 'ldshop', name: 'LDShop', defaultCurrency: 'CAD' },
    { id: 'other', name: 'Other', defaultCurrency: 'CAD' },
  ],
  catalog: [
    {
      id: 'monthly-card',
      name: 'Monthly Card',
      category: 'subscription',
      // Rough CAD fallback, only used if the exchange rate can't be fetched.
      price: 699,
      otherPrices: { USD: 499 },
      // 6 Originite Prime on purchase + 200 Orundum a day for 30 days.
      grants: { originite: 6, orundum: 6000 },
      durationDays: 30,
    },
  ],
}
