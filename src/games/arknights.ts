import { arknightsEvents } from './events/arknights'
import { arknightsRecruit } from './recruit/arknights'
import type { GameConfig } from './types'

// Arknights (global). Work in progress: the shop only has the Monthly Card for now; it's much
// bigger and will be filled in once the user knows it.
// - No official web top-up: in game, or third-party sites that buy in game for you.
// - Global prices are in USD everywhere, so the CAD list price is converted from USD at
//   the purchase date's exchange rate. (Check the real CAD charge later; see PLAN.md.)
// - 1 Originite Prime = 180 Orundum; one pull = 600 Orundum.

export const arknights: GameConfig = {
  id: 'arknights',
  name: 'Arknights',
  shortName: 'Arknights',
  notice: {
    // Yostar asks to say where it comes from and that commercial use is prohibited, without giving a wording.
    text: 'Derived from Arknights. Commercial use is prohibited. © Hypergryph / Yostar.',
    rules: 'https://www.arknights.global/fankit/guidelines',
  },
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
      { id: 'kernel-permit', name: 'Kernel Headhunting Permit' },
      { id: 'ten-kernel-permit', name: '10-roll Kernel Headhunting Permit' },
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
      {
        // Orundum works on both; each kind of permit only on its own.
        id: 'kernel',
        name: 'Kernel pulls',
        unit: 'Orundum',
        cost: 600,
        sources: [
          { id: 'kernel-permit', value: 600 },
          { id: 'ten-kernel-permit', value: 6000 },
          { id: 'orundum', value: 1 },
          { id: 'originite', value: 180, extra: true },
        ],
      },
    ],
    extraLabel: 'from Originite Prime',
    extraNote: 'The extra is only if you convert your Originite Prime (180 Orundum each), which is also used for skins and sanity. Orundum counts for both kinds of pulls, but can only be spent once.',
  },
  pullName: 'Headhunting Permit',
  // Rules and where they're from: docs/GAME-RULES.md. The banner list updates itself (scripts/banners/arknights.ts).
  pulls: {
    rarities: [6, 5, 4, 3],
    rarityColors: { 6: 'orange', 5: 'gold', 4: 'purple', 3: 'blue' },
    kinds: { character: { name: 'Operator', dupe: { prefix: 'P', start: 1, max: 6 } } },
    tabs: [
      { id: 'standard', name: 'Standard', types: ['standard', 'event', 'joint', 'orient', 'front'] },
      { id: 'kernel', name: 'Kernel', types: ['kernel', 'locating'] },
      { id: 'limited', name: 'Limited', types: ['limited', 'crossover'] },
      { id: 'celebration', name: 'Celebration', types: ['celebration', 'kernel-celebration'] },
      { id: 'recruitment', name: 'Recruitment', types: ['recruitment'] },
    ],
    statsFirst: ['limited', 'crossover', 'event'],
    // 6★: 2%, and 2 points more per pull after 50 without one, so certain on the 99th.
    topRate: { base: 0.02, step: 0.02 },
    plan: [
      { type: 'event', name: 'Event' },
      { type: 'standard', name: 'Standard', goal: 'either one' },
      { type: 'standard', name: 'Standard', goal: 'a specific one', of: 2 },
      { type: 'joint', name: 'Joint Operation', goal: 'any of them', whenRunning: true },
      { type: 'orient', name: 'Orienteering', goal: 'any you choose', whenRunning: true },
      { type: 'front', name: 'The Front That Was', goal: 'any of them', whenRunning: true },
      { type: 'crossover', name: 'Crossover' },
      { type: 'limited', name: 'Limited', goal: 'the limited one', of: 2 },
      { type: 'kernel', name: 'Kernel', goal: 'either one' },
      { type: 'kernel', name: 'Kernel', goal: 'a specific one', of: 2 },
      { type: 'locating', name: 'Kernel Locating', goal: 'either one you choose', whenRunning: true },
    ],
    bannerTypes: [
      { id: 'standard', name: 'Standard Headhunting', kind: 'character', hardPity: 99, softPity: 51, pityGroup: 'standard', rateUp: 0.5, focus: [150, 300], pool: 'standard', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0.5, midKinds: ['character'] } },
      { id: 'event', name: 'Event Headhunting', kind: 'character', hardPity: 99, softPity: 51, pityGroup: 'standard', rateUp: 0.5, focus: [150], pool: 'standard', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0.5, midKinds: ['character'] } },
      { id: 'joint', name: 'Joint Operation', kind: 'character', hardPity: 99, softPity: 51, pityGroup: 'standard', rateUp: 1, titled: true, rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 1, midKinds: ['character'] } },
      { id: 'orient', name: 'Orienteering Headhunting', kind: 'character', hardPity: 99, softPity: 51, pityGroup: 'standard', rateUp: 1, titled: true, choose: [3, 3], pool: 'standard', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0.6, midKinds: ['character'] } },
      { id: 'front', name: 'The Front That Was', kind: 'character', hardPity: 99, softPity: 51, pityGroup: 'standard', rateUp: 1, titled: true, pool: 'standard', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0.6, midKinds: ['character'] } },
      { id: 'kernel', name: 'Kernel Headhunting', kind: 'character', hardPity: 99, softPity: 51, pityGroup: 'kernel', rateUp: 0.5, focus: [150, 300], pool: 'kernel', bankGroup: 'kernel', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0.5, midKinds: ['character'] } },
      { id: 'locating', name: 'Kernel Locating', kind: 'character', hardPity: 99, softPity: 51, pityGroup: 'kernel', rateUp: 0.5, titled: true, choose: [2, 3], pool: 'kernel', bankGroup: 'kernel', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0.5, midKinds: ['character'] } },
      { id: 'limited', name: 'Limited Headhunting', kind: 'character', hardPity: 99, softPity: 51, carries: false, rateUp: 0.7, claim: 300, shop: { top: 300, mid: 75 }, numberBy: 'banner', pool: 'standard', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0.5, midKinds: ['character'] } },
      { id: 'crossover', name: 'Crossover Headhunting', kind: 'character', hardPity: 99, softPity: 51, carries: false, rateUp: 0.5, spark: 120, sparkAgain: true, numberBy: 'banner', pool: 'standard', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0.5, midKinds: ['character'] } },
      { id: 'celebration', name: 'Celebration', kind: 'character', hardPity: 99, softPity: 51, carries: false, titled: true, dated: true, pool: 'standard', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0, midKinds: ['character'] } },
      { id: 'kernel-celebration', name: 'Celebration - Kernel', kind: 'character', hardPity: 99, softPity: 51, carries: false, titled: true, dated: true, pool: 'kernel', bankGroup: 'kernel', rates: { mid: 0.08, midEvery: 10, midOnce: true, midRateUp: 0, midKinds: ['character'] } },
      { id: 'recruitment', name: 'Recruitment', kind: 'character', hardPity: 0, outside: { button: 'From recruitment', units: arknightsRecruit.operators.filter(([, stars]) => stars === 6).map(([name]) => name).sort() } },
    ],
  },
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
