import type { CatalogItem, Channel, Grants } from './types'

// HoYoverse games share store structure: six top-up tiers with a first-purchase
// double bonus, a monthly pass and a battle pass. Prices here are CAD, tax-inclusive.

export const HOYO_CHANNELS: Channel[] = [
  { id: 'official', name: 'Official (CAD)', defaultCurrency: 'CAD' },
  { id: 'official-jpy', name: 'HoYo web shop (JPY)', defaultCurrency: 'JPY' },
  { id: 'lootbar', name: 'Lootbar', defaultCurrency: 'CAD' },
  { id: 'ldshop', name: 'LDShop', defaultCurrency: 'CAD' },
  { id: 'other', name: 'Other', defaultCurrency: 'CAD' },
]

/** [base amount, normal bonus] for the six standard tiers. */
const TIER_AMOUNTS: [number, number][] = [
  [60, 0],
  [300, 30],
  [980, 110],
  [1980, 260],
  [3280, 600],
  [6480, 1600],
]

/** Builds the six top-up tiers for a premium currency. `prices` are CAD cents, low to high. */
export function hoyoTopUps(currencyId: string, prices: number[]): CatalogItem[] {
  return TIER_AMOUNTS.map(([base, bonus], i) => {
    const grants: Grants = { [currencyId]: base + bonus }
    const firstTimeGrants: Grants = { [currencyId]: base * 2 }
    return {
      id: `topup-${base}`,
      name: `${(base + bonus).toLocaleString('en-CA')} pack`,
      category: 'topup',
      price: prices[i],
      grants,
      firstTimeGrants,
    }
  })
}
