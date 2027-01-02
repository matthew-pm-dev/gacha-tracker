import { hsrEvents } from './events/hsr'
import { HOYO_CHANNELS, HOYO_PRICE, hoyoBannerTypes, hoyoNotice, hoyoTopUps } from './hoyo'
import type { GameConfig } from './types'

// Same store structure as Genshin. CAD prices for the passes and bundles confirmed by the user (2026).
export const hsr: GameConfig = {
  id: 'hsr',
  name: 'Honkai: Star Rail',
  shortName: 'HSR',
  notice: hoyoNotice('Honkai: Star Rail', 'https://www.hoyolab.com/article/17883171'),
  available: true,
  events: hsrEvents,
  gearSoon: { icon: 'gem', title: 'Relic loadouts: under construction' },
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
  pulls: {
    rarities: [5, 4, 3],
    kinds: {
      character: { name: 'Character', dupe: { prefix: 'E', start: 0, max: 6 } },
      weapon: { name: 'Light Cone', dupe: { prefix: 'S', start: 1, max: 5 } },
    },
    // Useful on several teams at once.
    copyItems: ['Dance! Dance! Dance!'],
    bannerTypes: [
      ...hoyoBannerTypes(
        { character: 'Character Event Warp', weapon: 'Light Cone Event Warp', standard: 'Stellar Warp' },
        { character: 0.051, weapon: 0.066, standard: 0.051 },
      ),
      // The Fate collab: no end date, no featured 4★s, and pity shared only among each other. (Other collabs, like Ellen's, are ordinary warps.)
      { id: 'collab', name: 'Character Collaboration Warp', kind: 'character', hardPity: 90, softPity: 74, rateUp: 0.5, guarantee: true, openEnded: true, pickerGroup: 'Fate collab', sideline: 'pulled', splitFrom: 'character', rates: { mid: 0.051, midEvery: 10 } },
      { id: 'collab-cone', name: 'Light Cone Collaboration Warp', kind: 'weapon', hardPity: 80, softPity: 65, rateUp: 0.75, guarantee: true, openEnded: true, pickerGroup: 'Fate collab', sideline: 'pulled', splitFrom: 'weapon', rates: { mid: 0.066, midEvery: 10 } },
    ],
  },
  pullName: 'Star Rail Special Pass',
  channels: HOYO_CHANNELS,
  catalog: [
    {
      id: 'express-pass',
      name: 'Express Supply Pass',
      category: 'subscription',
      price: 699,
      otherPrices: HOYO_PRICE.monthly,
      promoBase: 300,
      grants: { oneiric: 300, jade: 2700 },
      durationDays: 30,
    },
    {
      id: 'battlepass',
      name: 'Nameless Glory',
      category: 'battlepass',
      price: 1299,
      otherPrices: HOYO_PRICE.battlepass,
      promoBase: 680,
      grants: { jade: 680, 'special-pass': 4 },
    },
    {
      id: 'battlepass-premium',
      name: 'Nameless Medal',
      category: 'battlepass',
      price: 2499,
      otherPrices: { JPY: 2480, USD: 1999 },
      grants: { jade: 680, 'special-pass': 4 },
    },
    ...hoyoTopUps('oneiric', [129, 679, 2049, 3899, 6799, 13499]),
    // Recurring patch bundles (names change slightly each patch).
    {
      id: 'bundle-1-pull',
      name: 'Special Ticket 1 Pull',
      category: 'bundle',
      price: 129,
      otherPrices: HOYO_PRICE.tier1,
      grants: { 'special-pass': 1 },
    },
    {
      id: 'bundle-5-day-login',
      name: 'Special Assistance 5 Day Login',
      category: 'bundle',
      price: 699,
      otherPrices: HOYO_PRICE.tier2,
      grants: { 'special-pass': 4, oneiric: 320 },
    },
    {
      id: 'bundle-10-pull',
      name: 'Special Pass Giftbox 10 Pull',
      category: 'bundle',
      price: 1999,
      otherPrices: HOYO_PRICE.tier3,
      grants: { 'special-pass': 10 },
    },
  ],
}
