import { genshinEvents } from './events/genshin'
import { genshinGear } from './gear/genshin'
import { HOYO_CHANNELS, HOYO_PRICE, hoyoBannerTypes, hoyoTopUps } from './hoyo'
import type { GameConfig } from './types'

export const genshin: GameConfig = {
  id: 'genshin',
  name: 'Genshin Impact',
  shortName: 'Genshin',
  notice: {
    text: '© All rights reserved by COGNOSPHERE. Other properties belong to their respective owners.',
    rules: 'https://www.hoyolab.com/article/143107',
  },
  available: true,
  primaryCurrency: 'primogem',
  currencies: [
    { id: 'primogem', name: 'Primogem', value: 1 },
    { id: 'genesis', name: 'Genesis Crystal', value: 1 },
    { id: 'fate', name: 'Intertwined Fate', value: 160 },
  ],
  pullCost: 160,
  bank: {
    currencies: [
      { id: 'fate', name: 'Intertwined Fate' },
      { id: 'primogem', name: 'Primogem' },
      { id: 'genesis', name: 'Genesis Crystal' },
      { id: 'starglitter', name: 'Masterless Starglitter' },
    ],
    groups: [
      {
        id: 'limited',
        name: 'Wishes',
        unit: 'Primogems',
        cost: 160,
        sources: [
          { id: 'fate', value: 160 },
          { id: 'primogem', value: 1 },
          { id: 'genesis', value: 1 },
          // 5 Starglitter per Fate in the shop (no limit).
          { id: 'starglitter', value: 32, separate: true },
        ],
      },
    ],
  },
  pulls: {
    rarities: [5, 4, 3],
    kinds: {
      character: { name: 'Character', dupe: { prefix: 'C', start: 0, max: 6 } },
      weapon: { name: 'Weapon', dupe: { prefix: 'R', start: 1, max: 5 } },
    },
    displayNames: { Anastasya: 'Tsaritsa Anastasya' },
    // Universal supports: players want as many as they can get.
    copyItems: ['Favonius Sword', 'Favonius Greatsword', 'Favonius Lance', 'Favonius Codex', 'Favonius Warbow'],
    bannerTypes: hoyoBannerTypes(
      { character: 'Character Event Wish', weapon: 'Weapon Event Wish', standard: 'Standard Wish' },
      { character: 0.051, weapon: 0.06, standard: 0.051 },
    ).map(
      // Weapon soft pity starts a little earlier in Genshin. The worst case is for either featured weapon: which
      // one is charted isn't recorded (TODO.md), and a Fate Point makes it certain on the next 5★.
      (b) => (b.id === 'weapon' ? { ...b, softPity: 63, worstNote: 'Counts either featured weapon. The one you charted: 80 with a Fate Point, 160 without.' } : b),
    ),
  },
  events: genshinEvents,
  gear: genshinGear,
  pullName: 'Intertwined Fate',
  channels: HOYO_CHANNELS,
  catalog: [
    {
      id: 'welkin',
      name: 'Blessing of the Welkin Moon',
      category: 'subscription',
      price: 679,
      otherPrices: HOYO_PRICE.monthly,
      promoBase: 300,
      grants: { genesis: 300, primogem: 2700 },
      durationDays: 30,
    },
    {
      id: 'battlepass',
      name: 'Gnostic Hymn',
      category: 'battlepass',
      price: 1349,
      otherPrices: HOYO_PRICE.battlepass,
      promoBase: 680,
      grants: { primogem: 680, fate: 4 },
    },
    {
      // CAD price estimated (about twice Gnostic Hymn); check in the shop.
      id: 'battlepass-premium',
      name: 'Gnostic Chorus',
      category: 'battlepass',
      price: 2699,
      otherPrices: HOYO_PRICE.battlepassPremium,
      grants: { primogem: 680, fate: 4 },
    },
    ...hoyoTopUps('genesis', [129, 679, 2049, 3899, 6799, 13499]),
  ],
}
