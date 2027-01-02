import { hi3Events } from './events/hi3'
import { HOYO_CHANNELS, HOYO_PRICE, hoyoNotice } from './hoyo'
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

const TORUS = "Einstein's Torus x30"

const fmt = (n: number) => n.toLocaleString('en-CA')

export const hi3: GameConfig = {
  id: 'hi3',
  name: 'Honkai Impact 3rd',
  shortName: 'HI3',
  notice: hoyoNotice('Honkai Impact 3rd', 'https://www.hoyolab.com/article/1463874'),
  available: true,
  events: hi3Events,
  primaryCurrency: 'crystal',
  currencies: [
    { id: 'crystal', name: 'Crystal', value: 1 },
    // B-Chips buy passes and bundles, not pulls, so they don't count toward pulls.
    // They can't be earned in game, so the app works out how many you have.
    { id: 'bchip', name: 'B-Chip', value: 0, purchaseOnly: true },
    // Equipment pulls; from B-Chip bundles. One card = one pull.
    { id: 'focused', name: 'Equipment Supply Card', value: 280 },
  ],
  pullCost: 280,
  bank: {
    currencies: [
      { id: 'crystal', name: 'Crystal' },
      // Part 2's names. The ids are part 1's (Expansion, Focused), kept because saved amounts use them.
      { id: 'expansion', name: 'Battlesuit Supply Card', hideWorth: true },
      { id: 'focused', name: 'Equipment Supply Card', hideWorth: true },
      { id: 'dorm', name: 'Dorm Supply Card', keepAtLeast: 20, keepNote: 'Keep 20 for spend events' },
    ],
    groups: [
      {
        id: 'expansion',
        name: 'Battlesuit pulls',
        unit: 'Crystals',
        cost: 280,
        sources: [
          { id: 'expansion', value: 280 },
          { id: 'crystal', value: 1, extra: true },
        ],
      },
      {
        id: 'focused',
        name: 'Equipment pulls (and AstralOps)',
        unit: 'Crystals',
        cost: 280,
        sources: [
          { id: 'focused', value: 280 },
          { id: 'crystal', value: 1, extra: true },
        ],
      },
    ],
    extraNote: 'Crystals can go to either kind of pull, so each box shows the most it could reach. You can’t max out both at once.',
    extraLabel: 'from Crystals',
    extraIsMain: true,
  },
  pullName: 'Supply pull',
  // Supply rules from the HI3 wiki (Battlesuit Supply, Supplies). Featured items are guaranteed
  // within a count that resets only on a featured item and carries to the next banner; there's
  // no 50/50. Part 1 (before 7.3) logged off-rate equipment too (purple); part 2 logs only hits.
  pulls: {
    rarities: [5, 4],
    rarityNames: { 5: 'Featured', 4: 'Off-rate' },
    view: 'kinds',
    kinds: {
      // Battlesuits rank up S0 to S3 with each copy.
      character: { name: 'Battlesuit', dupe: { prefix: 'S', start: 0, max: 3 } },
      // Weapons and stigmata: a second copy is just a dupe.
      weapon: { name: 'Equipment', dupe: { prefix: '', start: 1, max: 1, pastMaxLabel: 'dupe' } },
      astralop: { name: 'ELF / AstralOp', dupe: { prefix: '', start: 0, max: 2, labels: ['S', 'SS', 'SSS'] } },
    },
    materials: [TORUS],
    // Part 2 supplies give the featured items, A-rank battlesuits (Battlesuit Supply) or materials: no off-rate gear.
    bannerTypes: [
      { id: 'battlesuit', name: 'Battlesuit Supply', kind: 'character', hardPity: 90, featuredPity: true, onlyFeatured: true, newFirst: true, bankGroup: 'expansion' },
      // Featured weapon within 60; its stigmata are listed as featured too but don't reset the count.
      // Numbered by total pulls: players pull until the weapon comes, and stigmata are common.
      { id: 'equipment', name: 'Equipment Supply', kind: 'weapon', weaponArt: true, hardPity: 60, featuredPity: true, onlyFeatured: true, newFirst: true, numberBy: 'banner', bankGroup: 'focused' },
      {
        id: 'astralop',
        name: 'AstralOp Supply',
        kind: 'astralop',
        hardPity: 60,
        featuredPity: true,
        onlyFeatured: true,
        // Valuable to newer accounts (PRI-ARMs), so some players count them.
        extraPicks: [{ name: TORUS, rarity: 4, kind: 'astralop' }],
        bankGroup: 'focused',
      },
      // Rank-up supplies for part 2 battlesuits and their weapon (since 8.2). Unlike the ones above, the
      // count doesn't carry over to the next one. Ascension takes its own cards, which the bank
      // doesn't track, so it has no bank group; Armament takes Equipment Supply Cards.
      { id: 'ascension', name: 'Ascension Supply', kind: 'character', hardPity: 90, featuredPity: true, onlyFeatured: true, carries: false, bankGroup: 'none' },
      { id: 'armament', name: 'Armament Ascension', kind: 'weapon', weaponArt: true, hardPity: 60, featuredPity: true, onlyFeatured: true, carries: false, numberBy: 'banner', bankGroup: 'focused' },
      // Part 1 supplies (before 7.3).
      { id: 'expansion', name: 'Expansion Supply (part 1)', kind: 'character', hardPity: 100, featuredPity: true, bankGroup: 'expansion', retired: true },
      // An on-banner item (weapon or stigma, any of them) within 50, and each one resets the count. The 50
      // is from memory; the wiki doesn't list it.
      { id: 'focused', name: 'Focused Supply (part 1)', kind: 'weapon', hardPity: 50, carries: false, bankGroup: 'focused', retired: true },
      { id: 'elf', name: 'ELF Supply (part 1)', kind: 'astralop', hardPity: 100, featuredPity: true, bankGroup: 'focused', retired: true },
    ],
  },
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
