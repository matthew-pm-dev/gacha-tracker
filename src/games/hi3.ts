import { HOYO_CHANNELS, HOYO_PRICE } from './hoyo'
import type { CatalogItem, GameConfig } from './types'

// Honkai Impact 3rd: real money only buys Crystals, B-Chips and the Monthly Card. Battle
// passes, bundles etc. are bought with B-Chips inside the game (items with paidWith: 'bchip').
// Amounts and CAD prices are from the user's sheet and the official top-up page (Dec 2026).

const PRICE = {
  p1: { cad: 129, ...HOYO_PRICE.tier1 },
  p5: { cad: 679, ...HOYO_PRICE.tier2 },
  p10: { cad: 1349, ...HOYO_PRICE.battlepass },
  p15: { cad: 2049, ...HOYO_PRICE.tier3 },
  p20: { cad: 2699, ...HOYO_PRICE.battlepassPremium },
  p30: { cad: 3899, JPY: 3680, USD: 2999 },
  p50: { cad: 6799, JPY: 6100, USD: 4999 },
  p100: { cad: 13499, JPY: 12000, USD: 9999 },
}
type Price = (typeof PRICE)[keyof typeof PRICE]

/** [base, normal amount, price]. First purchase gives double the base instead of the normal amount. */
const CRYSTALS: [number, number, Price][] = [
  [65, 65, PRICE.p1],
  [330, 330, PRICE.p5],
  [660, 710, PRICE.p10],
  [1320, 1430, PRICE.p20],
  [3300, 3860, PRICE.p50],
  [6600, 8088, PRICE.p100],
]
/** [amount, price]. No bonus of any kind. */
const BCHIPS: [number, Price][] = [
  [65, PRICE.p1],
  [330, PRICE.p5],
  [990, PRICE.p15],
  [1320, PRICE.p20],
  [1980, PRICE.p30],
  [3300, PRICE.p50],
  [6600, PRICE.p100],
]

const fmt = (n: number) => n.toLocaleString('en-CA')

export const hi3: GameConfig = {
  id: 'hi3',
  name: 'Honkai Impact 3rd',
  shortName: 'HI3',
  available: true,
  primaryCurrency: 'crystal',
  currencies: [
    { id: 'crystal', name: 'Crystal', value: 1 },
    // B-Chips buy passes and bundles, not pulls, so they don't count toward pulls.
    // They can't be earned in game, so the app works out how many you have.
    { id: 'bchip', name: 'B-Chip', value: 0, purchaseOnly: true },
    // Equipment pulls; from B-Chip bundles. One card = one pull.
    { id: 'focused', name: 'Focused Supply Card', value: 280 },
  ],
  pullCost: 280,
  bank: {
    currencies: [
      { id: 'crystal', name: 'Crystal' },
      { id: 'expansion', name: 'Expansion Supply Card' },
      { id: 'focused', name: 'Focused Supply Card' },
      { id: 'dorm', name: 'Dorm Supply Card', keepAtLeast: 20, keepNote: 'Keep 20 for spend events' },
    ],
    groups: [
      {
        id: 'expansion',
        name: 'Expansion pulls (characters)',
        unit: 'Crystals',
        cost: 280,
        sources: [
          { id: 'expansion', value: 280 },
          { id: 'crystal', value: 1, extra: true },
        ],
      },
      {
        id: 'focused',
        name: 'Focused pulls (equipment, Astral Ops)',
        unit: 'Crystals',
        cost: 280,
        sources: [
          { id: 'focused', value: 280 },
          { id: 'crystal', value: 1, extra: true },
        ],
      },
    ],
    extraNote: 'Crystals can go to either kind of pull, so each line shows the most it could reach. You can’t max out both at once.',
    extraLabel: 'from Crystals',
    extraIsMain: true,
    total: { row: 'crystal', label: 'Crystals including cards', values: { crystal: 1, expansion: 280, focused: 280 } },
  },
  pullName: 'Supply pull',
  channels: HOYO_CHANNELS,
  catalog: [
    {
      // 330 up front + 60 a day for 30 days + 500 for every 15 days claimed (confirmed by the user).
      id: 'monthly-card',
      name: 'Monthly Card',
      category: 'subscription',
      price: 679,
      otherPrices: HOYO_PRICE.monthly,
      grants: { crystal: 3130 },
      durationDays: 30,
      missableBonus: { currency: 'crystal', amount: 500, perUnit: 2, label: 'Missed 15-day bonuses' },
    },
    ...CRYSTALS.map(
      ([base, normal, p]): CatalogItem => ({
        id: `crystal-${base}`,
        name: `${fmt(normal)} Crystals`,
        category: 'topup',
        price: p.cad,
        otherPrices: { JPY: p.JPY, USD: p.USD },
        promoBase: base,
        grants: { crystal: normal },
        firstTimeGrants: { crystal: base * 2 },
      }),
    ),
    ...BCHIPS.map(
      ([amount, p]): CatalogItem => ({
        id: `bchip-${amount}`,
        name: `${fmt(amount)} B-Chips`,
        category: 'topup',
        price: p.cad,
        otherPrices: { JPY: p.JPY, USD: p.USD },
        grants: { bchip: amount },
      }),
    ),
    // Bought with B-Chips. Costs from a fan guide (Dec 2026); what they give isn't filled in yet,
    // and the pass has changed over the years (Part 2 updated it).
    { id: 'bp-knight', name: 'Battle Pass (Knight)', category: 'battlepass', price: 600, paidWith: 'bchip', grants: {} },
    { id: 'bp-paladin', name: 'Battle Pass (Paladin)', category: 'battlepass', price: 1280, paidWith: 'bchip', grants: {} },
    // Permanent recurring B-Chip bundles (confirmed by the user, Dec 2026).
    {
      id: 'bundle-weekly-equipment',
      name: 'Weekly equipment bundle (2 supply cards)',
      category: 'bundle',
      price: 300,
      paidWith: 'bchip',
      grants: { focused: 2 },
      limit: { count: 1, per: 'week' },
    },
    {
      id: 'bundle-monthly-equipment',
      name: 'Monthly equipment bundle (10 supply cards + 680 Crystals)',
      category: 'bundle',
      price: 1980,
      paidWith: 'bchip',
      grants: { focused: 10, crystal: 680 },
      limit: { count: 1, per: 'month' },
    },
  ],
}
