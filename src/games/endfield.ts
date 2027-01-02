import { endfieldEvents } from './events/endfield'
import type { CatalogItem, Channel, GameConfig } from './types'

// Arknights: Endfield. Official CAD prices are shown before tax; the store adds sales tax
// (5% by default, editable per game on the Prices page).
// Amounts and prices from the GRYPHLINE Top-up Center (Dec 2026) and the user's sheet.
// Left out on purpose (one-time starter or poor-value items): Mine bits of Origeometry ($2.99),
// Monthly/Weekly Materials Bundle, HR Support Bundle, ID Info Update Pack, Grand Vision
// Arsenal Bundle, All Rounder Bundle. Add them as custom items if ever bought.

const CHANNELS: Channel[] = [
  { id: 'ingame', name: 'In-game top-up', defaultCurrency: 'CAD', official: true },
  { id: 'topup-center', name: 'GRYPHLINE Top-up Center', defaultCurrency: 'CAD', official: true },
  { id: 'lootbar', name: 'Lootbar', defaultCurrency: 'CAD' },
  { id: 'ldshop', name: 'LDShop', defaultCurrency: 'CAD' },
  { id: 'other', name: 'Other', defaultCurrency: 'CAD' },
]

/** [shop name, base, normal amount, first-time amount or null, CAD cents]. */
const ORIGEOMETRY: [string, number, number, number | null, number][] = [
  ['set', 21, 26, 42, 1199],
  ['pile', 34, 42, 68, 1799],
  ['bag', 57, 71, 114, 2999],
  ['box', 92, 115, 184, 4999],
  ['crate', 194, 242, 388, 9999],
  ['truckload', 320, 400, null, 14999],
]

export const endfield: GameConfig = {
  id: 'endfield',
  name: 'Arknights: Endfield',
  shortName: 'Endfield',
  notice: {
    // Its guidelines ask for no notice, only that nothing looks official.
    text: 'Derived from Arknights: Endfield. © Hypergryph / GRYPHLINE.',
    rules: 'https://endfield.gryphline.com/en-us/news/4497',
  },
  available: true,
  events: endfieldEvents,
  primaryCurrency: 'oroberyl',
  currencies: [
    { id: 'oroberyl', name: 'Oroberyl', value: 1 },
    // Origeometry converts to 75 Oroberyl (or 25 Arsenal Tickets).
    { id: 'origeometry', name: 'Origeometry', value: 75 },
    // Banner-locked pull from the per-banner 10-pull bundle.
    { id: 'temp-permit', name: 'Temp HH Permit', value: 500 },
    // Weapon banner currency. Not interchangeable with character pulls, so it gets
    // its own total instead of counting toward pulls.
    // pullCost 198: the game only sells 10-pulls (1,980), but stats count one pull as 198.
    // Bundle costs are split by value: Origeometry buys 75 Oroberyl or 25 tickets, so 1 ticket ~ 3 Oroberyl.
    { id: 'arsenal', name: 'Arsenal Ticket', value: 0, splitValue: 3, pullCost: 198 },
  ],
  pullCost: 500,
  bank: {
    currencies: [
      { id: 'oroberyl', name: 'Oroberyl' },
      { id: 'chartered', name: 'Chartered HH Permit' },
      // From pulling duplicates; the Bond Quota Exchange sells Chartered HH Permits at 25 each, no limit.
      { id: 'bond', name: 'Bond Quota' },
      { id: 'origeometry', name: 'Origeometry' },
      { id: 'arsenal', name: 'Arsenal Ticket' },
    ],
    groups: [
      {
        id: 'headhunting',
        name: 'Headhunting pulls',
        unit: 'Oroberyl',
        cost: 500,
        sources: [
          { id: 'chartered', value: 500 },
          { id: 'oroberyl', value: 1 },
          // 25 Bond Quota = 1 permit (= 500 Oroberyl); leftover quota doesn't mix with Oroberyl.
          { id: 'bond', value: 20, separate: true },
          { id: 'origeometry', value: 75, extra: true },
        ],
      },
      {
        id: 'arsenal',
        name: 'Arsenal pulls',
        unit: 'Arsenal Tickets',
        cost: 198,
        sources: [
          { id: 'arsenal', value: 1 },
          { id: 'origeometry', value: 25, extra: true },
        ],
      },
    ],
    extraLabel: 'from Origeometry',
    // Pulls the player will have on the next banner but can't hold yet (ticked on the Pull savings tab).
    planned: [
      { id: 'next-bundle', group: 'headhunting', after: 'chartered', pulls: 10, label: 'Buying the next banner’s 10-pull bundle' },
      {
        // Turns into 10 pulls of the next Chartered banner: they count toward its 80 and 120.
        id: 'dossier',
        group: 'headhunting',
        only: 'character',
        after: 'chartered',
        pulls: 10,
        label: 'Got the HH Dossier on the current banner',
      },
      // Every banner adds 5 banner-locked permits to the AIC Quota Exchange (like Genshin's Stardust shop, but per banner).
      { id: 'quota-shop', group: 'headhunting', after: 'chartered', pulls: 5, label: 'Buying the 5 banner pulls with AIC Quota' },
      // 3-day login event with every banner: 2 on day 1, 2 more on day 2, 1 more on day 3.
      {
        id: 'login-event',
        group: 'headhunting',
        after: 'chartered',
        pulls: 5,
        label: 'Banner login event',
        choices: [
          { pulls: 2, label: 'Pull on day 1 (2)' },
          { pulls: 4, label: 'Wait 1 day (4)' },
          { pulls: 5, label: 'Wait 2 days (5)' },
        ],
      },
    ],
    extraNote:
      'Origeometry buys either 75 Oroberyl or 25 Arsenal Tickets, so each line shows the most it could reach if all of it went there. You can’t max out both at once. (Arsenal pulls are sold 10 at a time, 1,980 tickets.)',
  },
  pulls: {
    rarities: [6, 5, 4],
    rarityColors: { 6: 'red', 5: 'gold', 4: 'purple', 3: 'blue' },
    kinds: {
      character: { name: 'Operator', dupe: { prefix: 'P', start: 0, max: 5 } },
      weapon: { name: 'Weapon', dupe: { prefix: 'P', start: 0, max: 5 } },
    },
    bannerTypes: [
      // 6★ by 80 (carries over), the featured operator by 120 on one banner (doesn't carry).
      { id: 'character', name: 'Chartered Headhunting', kind: 'character', hardPity: 80, softPity: 65, rateUp: 0.5, spark: 120, lossToLimited: 2, numberBy: 'banner', freePulls: 10, rates: { mid: 0.08, midEvery: 10, midKinds: ['character'] } },
      // Reruns (since 2026-09): pity is its own, never shared with Chartered Headhunting, and losses are standard ones only.
      // Simplified: on a later rerun of the same operator the game carries pity and the 120 over; here each starts at 0.
      { id: 'rerun', name: 'RE-Factor Headhunting', kind: 'character', hardPity: 80, softPity: 65, rateUp: 0.5, spark: 120, carries: false, numberBy: 'banner', freePulls: 10, rates: { mid: 0.08, midEvery: 10, midKinds: ['character'] } },
      // 6★ by 40, the featured weapon by 80 on one banner (confirmed by the user), 25% rate-up. Only 10 at a time.
      // Drop rates: 6★ 0.8% / 5★ 8% (5★ or better every 10) on Headhunting are official; the Arsenal's 5★ 15% is an estimate.
      // "Ends after 3 Chartered Headhunting banners" is the game's own wording. The updater (scripts/banners/parse.ts) has the 3 too.
      { id: 'weapon', name: 'Arsenal Exchange', kind: 'weapon', hardPity: 40, rateUp: 0.25, spark: 80, carries: false, numberBy: 'banner', pullsOf: 10, lasts: { banners: 3, of: 'character' }, bankGroup: 'arsenal', rates: { mid: 0.15, midEvery: 10, midKinds: ['weapon'] } },
      { id: 'standard', name: 'Standard Headhunting', kind: 'character', hardPity: 80, softPity: 65, numberBy: 'banner', rates: { mid: 0.08, midEvery: 10, midKinds: ['character'] } },
    ],
    // Loss pool also has the last banners' limited operators; anything not listed here counts as that.
    // Standard 6★s from the wiki's New Horizons Headhunting (Dec 2026).
    standardPool: ['Ardelia', 'Ember', 'Last Rite', 'Lifeng', 'Pogranichnik'],
  },
  pullName: 'HH Permit',
  channels: CHANNELS,
  addsSalesTax: true,
  defaultSalesTaxRate: 0.05,
  catalog: [
    {
      id: 'monthly-pass',
      name: 'Monthly Pass',
      category: 'subscription',
      price: 699,
      grants: { oroberyl: 3000 },
      durationDays: 30,
    },
    {
      id: 'protocol-pass',
      name: 'Protocol Pass',
      category: 'battlepass',
      price: 1299,
      grants: { oroberyl: 1480 },
    },
    {
      id: 'banner-10-pull',
      name: 'Banner 10-pull bundle',
      nameEachTime: 'Banner bundle name',
      nameSuffix: ' HH Bundle',
      category: 'bundle',
      price: 2199,
      grants: { 'temp-permit': 10 },
    },
    {
      id: 'arsenal-pack',
      name: 'Value Arsenal Ticket Pack',
      category: 'bundle',
      price: 1999,
      grants: { arsenal: 1980 },
    },
    {
      id: 'protocol-flow',
      name: 'Protocol Flow Bundle',
      category: 'bundle',
      price: 3999,
      grants: { 'temp-permit': 10, arsenal: 1980 },
    },
    ...ORIGEOMETRY.map(
      ([shop, base, normal, first, price]): CatalogItem => ({
        id: `origeometry-${base}`,
        name: `${normal} Origeometry (${shop})`,
        category: 'topup',
        price,
        promoBase: base,
        grants: { origeometry: normal },
        ...(first ? { firstTimeGrants: { origeometry: first } } : {}),
      }),
    ),
  ],
}
