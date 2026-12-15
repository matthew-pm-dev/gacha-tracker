import { describe, expect, it } from 'vitest'
import type { Purchase, PurchaseLine } from '../db/types'
import { hi3 } from '../games/hi3'
import { zzz } from '../games/zzz'
import type { CatalogItem } from '../games/types'
import { lineAmounts, lineGrants, purchaseAmounts } from './purchase'
import { doubleStatus, lastOfCategory, recentPatches, subscriptionStatus, summarize } from './summary'

const item = (id: string): CatalogItem => {
  const i = zzz.catalog.find((x) => x.id === id)
  if (!i) throw new Error(id)
  return i
}

function line(id: string, qty = 1, firstTimeDouble = false): PurchaseLine {
  const i = item(id)
  return {
    itemId: i.id,
    name: i.name,
    category: i.category,
    qty,
    unitPrice: i.price,
    firstTimeDouble,
    grants: lineGrants(i, qty, firstTimeDouble),
  }
}

function purchase(p: Partial<Purchase> & Pick<Purchase, 'date' | 'lines'>): Purchase {
  return {
    id: crypto.randomUUID(),
    gameId: 'zzz',
    channelId: 'official',
    patch: '',
    note: '',
    gift: false,
    paidAmount: p.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0),
    paidCurrency: 'CAD',
    fxRate: null,
    fxDate: null,
    fxFee: 0,
    bankAmount: null,
    bonusGrants: {},
    createdAt: '',
    updatedAt: '',
    ...p,
  }
}

describe('lineGrants', () => {
  it('doubles only the first unit of a first-time top-up', () => {
    expect(lineGrants(item('topup-6480'), 1, true)).toEqual({ monochrome: 12960 })
    expect(lineGrants(item('topup-6480'), 2, true)).toEqual({ monochrome: 12960 + 8080 })
    expect(lineGrants(item('topup-6480'), 2, false)).toEqual({ monochrome: 16160 })
  })
})

describe('purchaseAmounts', () => {
  it('matches the ZZZ sheet: monthly via HoYo JPY, bank $5.30 vs $6.79 list', () => {
    const p = purchase({
      date: '2026-03-24',
      channelId: 'official-jpy',
      lines: [line('membership')],
      paidAmount: 610,
      paidCurrency: 'JPY',
      fxRate: 0.0085967,
      fxDate: '2026-03-24',
      bankAmount: 530,
    })
    const a = purchaseAmounts(zzz, p)
    expect(a.source).toBe('bank')
    expect(a.discount).toBe(149)
    expect((a.discount / a.list).toFixed(4)).toBe('0.2194') // sheet F51: 21.94%
    expect(a.currency).toBe(3000)
  })

  it('estimates from the exchange rate plus card fee when no bank amount', () => {
    const p = purchase({
      date: '2026-03-24',
      lines: [line('membership')],
      paidAmount: 610,
      paidCurrency: 'JPY',
      fxRate: 0.0085967,
      fxFee: 0.025,
    })
    const a = purchaseAmounts(zzz, p)
    expect(a.source).toBe('estimate')
    expect(a.spent).toBe(537) // 524 × 1.025
  })

  it('counts a free promo as a 100% discount', () => {
    const a = purchaseAmounts(zzz, purchase({ date: '2026-01-22', lines: [line('membership')], paidAmount: 0 }))
    expect(a.spent).toBe(0)
    expect(a.discount).toBe(679)
  })

  it('counts gift currency but no spend or discount', () => {
    const a = purchaseAmounts(zzz, purchase({ date: '2025-12-25', gift: true, lines: [line('topup-6480')] }))
    expect(a).toMatchObject({ spent: 0, list: 0, discount: 0, currency: 8080, source: 'gift' })
  })

  it('adds web-shop bonus currency', () => {
    const p = purchase({ date: '2026-04-20', lines: [line('membership')], bonusGrants: { polychrome: 24 } })
    expect(purchaseAmounts(zzz, p).currency).toBe(3024)
  })
})

describe('lineAmounts', () => {
  it('splits one payment across several items by list price', () => {
    const p = purchase({
      date: '2026-07-28',
      lines: [line('bundle-4-pull'), line('bundle-6-pull'), line('bundle-10-pull')],
      paidAmount: 527 + 933 + 1590,
    })
    const lines = lineAmounts(zzz, p)
    expect(lines.reduce((s, l) => s + l.spent, 0)).toBe(3050)
    expect(lines.map((l) => l.list)).toEqual([679, 1199, 1999])
    // Proportional: each line gets the same ~21.3% discount.
    for (const l of lines) expect(l.discount / l.list).toBeCloseTo(1 - 3050 / 3877, 2)
  })
})

describe('summarize', () => {
  const purchases = [
    purchase({ date: '2026-01-01', channelId: 'lootbar', patch: '2.5', lines: [line('topup-6480')], paidAmount: 10008 }),
    purchase({ date: '2026-01-22', channelId: 'lootbar', patch: '2.5', lines: [line('membership')], paidAmount: 0 }),
    purchase({ date: '2026-02-01', patch: '2.6', lines: [line('topup-980', 1, true)] }),
    purchase({ date: '2026-02-02', patch: '2.6', gift: true, lines: [line('membership')] }),
  ]
  const s = summarize(zzz, purchases, { startDate: '2026-01-01', today: '2026-01-31' })

  it('totals spend, list price and discount, excluding gifts', () => {
    expect(s.totals.spent).toBe(10008 + 0 + 1999)
    expect(s.totals.list).toBe(12999 + 679 + 1999)
    expect(s.totals.discount).toBe(2991 + 679)
    expect(s.totals.giftCount).toBe(1)
  })

  it('counts currency including gifts and converts it to pulls', () => {
    expect(s.totals.currency).toBe(8080 + 3000 + 1960 + 3000)
    expect(s.totals.pulls).toBeCloseTo(16040 / 160)
  })

  it('computes days active inclusive of both ends', () => {
    expect(s.totals.daysActive).toBe(31)
  })

  it('groups by item, channel and patch', () => {
    const t3 = s.byItem.find((i) => i.itemId === 'topup-980')!
    expect(t3).toMatchObject({ count: 1, firstTimeCount: 1, currency: 1960 })
    expect(s.byChannel.get('lootbar')!.discount).toBe(2991 + 679)
    expect(s.byPatch.get('2.6')!.spent).toBe(1999)
    expect(s.byCategory.get('subscription')!.count).toBe(2)
  })
})

describe('subscriptionStatus', () => {
  it('stacks back-to-back cards', () => {
    const ps = [
      purchase({ date: '2026-01-01', lines: [line('membership')] }),
      purchase({ date: '2026-01-10', lines: [line('membership')] }),
    ]
    const st = subscriptionStatus(ps, zzz.catalog, '2026-01-15')
    expect(st.expiresOn).toBe('2026-03-02') // Jan 1 + 30 = Jan 31, + 30 = Mar 2
    expect(st.daysLeft).toBe(46)
  })
  it('restarts after a lapse', () => {
    const ps = [
      purchase({ date: '2026-01-01', lines: [line('membership')] }),
      purchase({ date: '2026-03-01', lines: [line('membership')] }),
    ]
    expect(subscriptionStatus(ps, zzz.catalog, '2026-03-05').expiresOn).toBe('2026-03-31')
  })
})

describe('doubleStatus', () => {
  it('marks tiers used since the last reset', () => {
    const ps = [
      purchase({ date: '2025-06-01', lines: [line('topup-60', 1, true)] }),
      purchase({ date: '2026-02-01', lines: [line('topup-980', 1, true)] }),
    ]
    const st = doubleStatus(ps, zzz.catalog, '2026-01-01')
    expect(st.find((s) => s.item.id === 'topup-60')!.usedOn).toBeNull()
    expect(st.find((s) => s.item.id === 'topup-980')!.usedOn).toBe('2026-02-01')
    expect(st).toHaveLength(6)
  })
})

describe('misc', () => {
  const ps = [
    purchase({ date: '2026-01-01', patch: '2.5', lines: [line('battlepass')] }),
    purchase({ date: '2026-03-01', patch: '2.6', lines: [line('battlepass')] }),
    purchase({ date: '2026-02-01', patch: '2.5', lines: [line('membership')] }),
  ]
  it('finds the last battle pass', () => {
    expect(lastOfCategory(ps, 'battlepass')).toMatchObject({ date: '2026-03-01', patch: '2.6' })
  })
  it('lists recent patches newest first', () => {
    expect(recentPatches(ps)).toEqual(['2.6', '2.5'])
  })
})

describe('HI3 B-Chips', () => {
  const hi3Line = (id: string, firstTimeDouble = false): PurchaseLine => {
    const i = hi3.catalog.find((x) => x.id === id)!
    return { itemId: i.id, name: i.name, category: i.category, qty: 1, unitPrice: i.price, firstTimeDouble, grants: lineGrants(i, 1, firstTimeDouble) }
  }

  it('matches the sheet: normal and first-time crystal amounts', () => {
    expect(hi3Line('crystal-6600').grants).toEqual({ crystal: 8088 })
    expect(hi3Line('crystal-6600', true).grants).toEqual({ crystal: 13200 })
    expect(hi3Line('crystal-660').grants).toEqual({ crystal: 710 })
    expect(hi3.catalog.find((x) => x.id === 'bchip-990')!.firstTimeGrants).toBeUndefined()
  })

  it('counts B-Chips separately and leaves them out of cost per pull', () => {
    const ps = [
      purchase({ gameId: 'hi3', date: '2026-01-01', lines: [hi3Line('crystal-3300')] }), // $67.99, 3,860 crystals
      purchase({ gameId: 'hi3', date: '2026-01-02', lines: [hi3Line('bchip-1980')] }), // $38.99
    ]
    const s = summarize(hi3, ps, { startDate: null, today: '2026-01-02' })
    expect(s.totals.spent).toBe(6799 + 3899)
    expect(s.totals.currency).toBe(3860)
    expect(s.totals.otherCurrencies).toEqual({ bchip: 1980 })
    expect(s.totals.costPerPull).toBeCloseTo(6799 / (3860 / 280))
  })
})
