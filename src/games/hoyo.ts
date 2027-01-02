import type { BannerType, CatalogItem, Channel, FanNotice, Grants } from './types'

// HoYoverse games share store structure: six top-up tiers with a first-purchase
// double bonus, a monthly pass and a battle pass. CAD prices are tax-inclusive.
// JPY prices are confirmed from real purchases in the user's sheets; USD are HoYo's standard tiers.

export const HOYO_CHANNELS: Channel[] = [
  { id: 'ingame', name: 'In-game top-up', defaultCurrency: 'CAD', official: true },
  { id: 'topup-center', name: 'HoYoverse Top-Up Center', defaultCurrency: 'CAD', official: true },
  { id: 'lootbar', name: 'Lootbar', defaultCurrency: 'CAD' },
  { id: 'ldshop', name: 'LDShop', defaultCurrency: 'CAD' },
  { id: 'other', name: 'Other', defaultCurrency: 'CAD' },
]

/** The notice HSR's, ZZZ's and HI3's fan content guides ask for, word for word. Genshin's has its own. */
export function hoyoNotice(game: string, rules: string): FanNotice {
  return {
    text: `© All rights reserved by miHoYo. Other properties and any right, title, and interest thereof and therein (intellectual property rights included) not derived from ${game} belong to their respective owners.`,
    rules,
  }
}

/** [base amount, normal bonus, JPY, USD cents] for the six standard tiers. */
const TIERS: [number, number, number, number][] = [
  [60, 0, 120, 99],
  [300, 30, 610, 499],
  [980, 110, 1840, 1499],
  [1980, 260, 3680, 2999],
  [3280, 600, 6100, 4999],
  [6480, 1600, 12000, 9999],
]

/** Standard HoYo JPY / USD prices for the common non-tier price points. */
export const HOYO_PRICE = {
  monthly: { JPY: 610, USD: 499 },
  battlepass: { JPY: 1220, USD: 999 },
  battlepassPremium: { JPY: 2440, USD: 1999 },
  tier1: { JPY: 120, USD: 99 },
  tier2: { JPY: 610, USD: 499 },
  tier3: { JPY: 1840, USD: 1499 },
} as const

/** Builds the six top-up tiers for a premium currency. `cadPrices` are CAD cents, low to high. */
export function hoyoTopUps(currencyId: string, cadPrices: number[]): CatalogItem[] {
  return TIERS.map(([base, bonus, jpy, usd], i) => {
    const grants: Grants = { [currencyId]: base + bonus }
    const firstTimeGrants: Grants = { [currencyId]: base * 2 }
    return {
      id: `topup-${base}`,
      name: `${(base + bonus).toLocaleString('en-CA')} pack`,
      category: 'topup',
      price: cadPrices[i],
      otherPrices: { JPY: jpy, USD: usd },
      promoBase: base,
      grants,
      firstTimeGrants,
    }
  })
}

/** Standard HoYo limited banners: 90 pity with a 50/50 and guarantee, 80 pity weapons at 75/25. */
/**
 * The three HoYo banner types. `mid`: the second rarity's base chance per pull on the character,
 * weapon and standard banners (official rate details); one is certain every 10 pulls, and half of
 * them (75% on the weapon banner) are the featured ones.
 */
export function hoyoBannerTypes(
  names: { character: string; weapon: string; standard: string },
  mid: { character: number; weapon: number; standard: number },
): BannerType[] {
  return [
    { id: 'character', name: names.character, kind: 'character', hardPity: 90, softPity: 74, rateUp: 0.5, guarantee: true, rates: { mid: mid.character, midEvery: 10, midRateUp: 0.5 } },
    { id: 'weapon', name: names.weapon, kind: 'weapon', hardPity: 80, softPity: 65, rateUp: 0.75, guarantee: true, rates: { mid: mid.weapon, midEvery: 10, midRateUp: 0.75 } },
    { id: 'standard', name: names.standard, kind: 'character', hardPity: 90, softPity: 74, rates: { mid: mid.standard, midEvery: 10 } },
  ]
}
