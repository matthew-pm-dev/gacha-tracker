import { describe, expect, it } from 'vitest'
import type { Purchase, PurchaseLine } from '../db/types'
import { endfield } from '../games/endfield'
import { hi3 } from '../games/hi3'
import { zzz } from '../games/zzz'
import type { CatalogItem } from '../games/types'
import { currencyBalance, grantsValue, lineAmounts, lineGrants, purchaseAmounts, taxedPrice } from './purchase'
import { eachTimeName, eachTimePart, limitReached } from './items'
import { weekStart } from '../lib/dates'
import { daysLeftText, passLevel, passNoticeDue, doubleStatus, lastOfCategory, recentPatches, splitSpend, subscriptionStatus, summarize } from './summary'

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
  it('uses the bank charge: paid in JPY, bank $5.40 vs $6.79 list', () => {
    const p = purchase({
      date: '2026-03-10',
      channelId: 'official-jpy',
      lines: [line('membership')],
      paidAmount: 610,
      paidCurrency: 'JPY',
      fxRate: 0.0086,
      fxDate: '2026-03-10',
      bankAmount: 540,
    })
    const a = purchaseAmounts(zzz, p)
    expect(a.source).toBe('bank')
    expect(a.discount).toBe(139)
    expect((a.discount / a.list).toFixed(4)).toBe('0.2047')
    expect(a.currency).toBe(3000)
  })

  it('estimates from the exchange rate plus card fee when no bank amount', () => {
    const p = purchase({
      date: '2026-03-10',
      lines: [line('membership')],
      paidAmount: 610,
      paidCurrency: 'JPY',
      fxRate: 0.0086,
      fxFee: 0.025,
    })
    const a = purchaseAmounts(zzz, p)
    expect(a.source).toBe('estimate')
    expect(a.spent).toBe(538) // 525 × 1.025
  })

  it('counts a free promo as a 100% discount', () => {
    const a = purchaseAmounts(zzz, purchase({ date: '2026-01-15', lines: [line('membership')], paidAmount: 0 }))
    expect(a.spent).toBe(0)
    expect(a.discount).toBe(679)
  })

  it('counts gift currency but no spend or discount', () => {
    const a = purchaseAmounts(zzz, purchase({ date: '2025-12-20', gift: true, lines: [line('topup-6480')] }))
    expect(a).toMatchObject({ spent: 0, list: 0, discount: 0, currency: 8080, source: 'gift' })
  })

  it('adds web-shop bonus currency', () => {
    const p = purchase({ date: '2026-04-10', lines: [line('membership')], bonusGrants: { polychrome: 24 } })
    expect(purchaseAmounts(zzz, p).currency).toBe(3024)
  })
})

describe('lineAmounts', () => {
  it('splits one payment across several items by list price', () => {
    const p = purchase({
      date: '2026-07-10',
      lines: [line('topup-300'), line('bundle-7-day-ticket'), line('bundle-10-pull')],
      paidAmount: 2600,
    })
    const lines = lineAmounts(zzz, p)
    expect(lines.reduce((s, l) => s + l.spent, 0)).toBe(2600)
    expect(lines.map((l) => l.list)).toEqual([679, 519, 1999])
    // Proportional: each line gets the same ~18.7% discount.
    for (const l of lines) expect(l.discount / l.list).toBeCloseTo(1 - 2600 / 3197, 2)
  })
})

describe('summarize', () => {
  const purchases = [
    purchase({ date: '2026-01-01', channelId: 'lootbar', patch: '2.5', lines: [line('topup-6480')], paidAmount: 10000 }),
    purchase({ date: '2026-01-15', channelId: 'lootbar', patch: '2.5', lines: [line('membership')], paidAmount: 0 }),
    purchase({ date: '2026-02-01', patch: '2.6', lines: [line('topup-980', 1, true)] }),
    purchase({ date: '2026-02-02', patch: '2.6', gift: true, lines: [line('membership')] }),
  ]
  const s = summarize(zzz, purchases, { startDate: '2026-01-01', today: '2026-01-31' })

  it('totals spend, list price and discount, excluding gifts', () => {
    expect(s.totals.spent).toBe(10000 + 0 + 1999)
    expect(s.totals.list).toBe(12999 + 679 + 1999)
    expect(s.totals.discount).toBe(2999 + 679)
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
    expect(s.byChannel.get('lootbar')!.discount).toBe(2999 + 679)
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

describe('monthly pass warnings', () => {
  it('green, yellow from 5 days left, orange from 3, red from 1', () => {
    expect([30, 6, 5, 4, 3, 2, 1, 0].map(passLevel)).toEqual(['ok', 'ok', 'low', 'low', 'soon', 'soon', 'out', 'out'])
    expect([daysLeftText(1), daysLeftText(2)]).toEqual(['1 day left', '2 days left'])
  })

  it('the notice shows from the day it runs out until closed, once per expiry, not for old ones', () => {
    const ps = [purchase({ date: '2026-01-01', lines: [line('membership')] })] // runs out Jan 31
    const due = (today: string, seen: string | null = null, list = ps) => passNoticeDue(subscriptionStatus(list, zzz.catalog, today), seen, today)
    expect(due('2026-01-30')).toBe(false)
    expect(due('2026-01-31')).toBe(true)
    expect(due('2026-02-05', '2026-01-31')).toBe(false) // closed
    expect(due('2026-02-14')).toBe(true)
    expect(due('2026-02-15')).toBe(false) // ran out over two weeks ago
    const renewed = [...ps, purchase({ date: '2026-02-02', lines: [line('membership')] })] // now Mar 4
    expect(due('2026-02-05', null, renewed)).toBe(false)
    expect(due('2026-03-04', '2026-01-31', renewed)).toBe(true)
    expect(due('2026-02-05', null, [])).toBe(false)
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

  it('tiers marked by hand keep that status until a later double purchase', () => {
    const ps = [purchase({ date: '2026-02-01', lines: [line('topup-980', 1, true)] })]
    const at = new Date(2026, 2, 1, 12).toISOString() // marked on 2026-03-01 (local)
    const marks = { 'topup-980': { available: true, at }, 'topup-60': { available: false, at } }
    const st = (list = ps) => Object.fromEntries(doubleStatus(list, zzz.catalog, null, marks).map((s) => [s.item.id, s]))
    expect(st()['topup-980']).toMatchObject({ usedOn: null, manual: true })
    expect(st()['topup-60']).toMatchObject({ usedOn: '2026-03-01', manual: true })
    // A double purchase dated after the mark wins again.
    const later = [...ps, purchase({ date: '2026-03-05', lines: [line('topup-980', 1, true)] })]
    expect(st(later)['topup-980']).toMatchObject({ usedOn: '2026-03-05', manual: false })
    // A reset after the mark clears it.
    expect(doubleStatus(ps, zzz.catalog, '2026-04-01', marks).find((s) => s.item.id === 'topup-60')!.usedOn).toBeNull()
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

  it('gives the normal and first-time crystal amounts', () => {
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

  it('Monthly Card: 3,130 Crystals, 500 less per missed 15-day bonus', () => {
    const card = hi3.catalog.find((x) => x.id === 'monthly-card')!
    expect(lineGrants(card, 1, false)).toEqual({ crystal: 330 + 1800 + 1000 })
    expect(lineGrants(card, 1, false, 1)).toEqual({ crystal: 2630 })
    expect(lineGrants(card, 2, false, 1)).toEqual({ crystal: 6260 - 500 })
    expect(lineGrants(card, 1, false, 5)).toEqual({ crystal: 2130 }) // at most 2 per card
  })

  it('works out B-Chips held from purchases minus spends', () => {
    const spend = (date: string, n: number) => purchase({ gameId: 'hi3', date, paidWith: 'bchip', paidAmount: n, lines: [{ ...hi3Line('bp-paladin'), unitPrice: n }] })
    const ps = [
      purchase({ gameId: 'hi3', date: '2026-01-01', lines: [hi3Line('bchip-6600')] }),
      purchase({ gameId: 'hi3', date: '2026-01-05', gift: true, lines: [hi3Line('bchip-330')] }), // gifted chips still count
      purchase({ gameId: 'hi3', date: '2026-01-02', lines: [hi3Line('crystal-3300')] }), // not B-Chips
      spend('2026-01-03', 1280),
      spend('2026-02-01', 1980),
    ]
    expect(currencyBalance(ps, 'bchip')).toBe(6600 + 330 - 1280 - 1980)
    expect(currencyBalance(ps, 'bchip', '2026-01-03')).toBe(6600 - 1280)
  })

  it('limits: once a week (from Monday) or once a calendar month', () => {
    const weekly = hi3.catalog.find((x) => x.id === 'bundle-weekly-equipment')!
    const monthly = hi3.catalog.find((x) => x.id === 'bundle-monthly-equipment')!
    const bought = (id: string, date: string) =>
      purchase({ gameId: 'hi3', date, paidWith: 'bchip', paidAmount: 300, lines: [{ ...hi3Line(id), unitPrice: 300 }] })
    expect(weekStart('2026-12-13')).toBe('2026-12-07') // Sunday → Monday before
    expect(weekStart('2026-12-14')).toBe('2026-12-14') // Monday
    const ps = [bought('bundle-weekly-equipment', '2026-12-08'), bought('bundle-monthly-equipment', '2026-12-01')]
    expect(limitReached(weekly, '2026-12-13', ps)).toHaveLength(1) // same week (Tue → Sun)
    expect(limitReached(weekly, '2026-12-14', ps)).toHaveLength(0) // next Monday
    expect(limitReached(weekly, '2026-12-13', ps, ps[0].id)).toHaveLength(0) // editing that purchase itself
    expect(limitReached(monthly, '2026-12-31', ps)).toHaveLength(1)
    expect(limitReached(monthly, '2027-01-01', ps)).toHaveLength(0)
    expect(limitReached(hi3.catalog.find((x) => x.id === 'bp-paladin')!, '2026-12-01', ps)).toHaveLength(0) // no limit
  })

  it('B-Chip bundles give supply cards and Crystals (a card is one pull)', () => {
    const monthly = hi3.catalog.find((x) => x.id === 'bundle-monthly-equipment')!
    expect(monthly.grants).toEqual({ focused: 10, crystal: 680 })
    expect(grantsValue(hi3, monthly.grants)).toBe(10 * 280 + 680)
  })

  it('B-Chip spends cost no money but move the B-Chips’ cost to what they bought', () => {
    const bundle: PurchaseLine = { itemId: 'b', name: 'Crystal bundle', category: 'bundle', qty: 1, unitPrice: 1320, firstTimeDouble: false, grants: { crystal: 2800 } }
    const bp: PurchaseLine = { itemId: 'bp-paladin', name: 'Battle Pass (Paladin)', category: 'battlepass', qty: 1, unitPrice: 1280, firstTimeDouble: false, grants: {} }
    const ps = [
      purchase({ gameId: 'hi3', date: '2026-01-01', lines: [hi3Line('bchip-6600')] }), // $134.99 for 6,600 B-Chips
      purchase({ gameId: 'hi3', date: '2026-01-02', paidWith: 'bchip', paidAmount: 1320, lines: [bundle] }),
      purchase({ gameId: 'hi3', date: '2026-01-03', paidWith: 'bchip', paidAmount: 1280, lines: [bp] }),
    ]
    expect(purchaseAmounts(hi3, ps[1])).toMatchObject({ spent: 0, list: 0, source: 'ingame', currency: 2800 })
    const s = summarize(hi3, ps, { startDate: null, today: '2026-01-03' })
    // Money is counted once, when the B-Chips were bought.
    expect(s.totals.spent).toBe(13499)
    expect(s.totals.count).toBe(1)
    expect(s.totals.currency).toBe(2800)
    // 1,320 of 6,600 B-Chips = a fifth of $134.99 went to Crystals.
    expect(s.totals.pullSpent).toBeCloseTo(13499 / 5)
    expect(s.totals.otherSpent.bchip).toBeCloseTo(13499 - 13499 / 5)
    const g = s.inGame[0]
    expect(g).toMatchObject({ currencyId: 'bchip', bought: 6600, spent: 2600, currency: 2800 })
    expect(g.estCost).toBeCloseTo((13499 * 2600) / 6600)
    expect(g.items.find((i) => i.itemId === 'bp-paladin')!.estCost).toBeCloseTo((13499 * 1280) / 6600)
    expect(s.byItem.map((i) => i.itemId)).toEqual(['bchip-6600'])
  })
})

describe('Endfield', () => {
  const tax = 0.05
  const efLine = (id: string, firstTimeDouble = false): PurchaseLine => {
    const i = endfield.catalog.find((x) => x.id === id)!
    return {
      itemId: i.id,
      name: i.name,
      category: i.category,
      qty: 1,
      unitPrice: taxedPrice(i.price, endfield, tax),
      firstTimeDouble,
      grants: lineGrants(i, 1, firstTimeDouble),
    }
  }

  it('Wild Roamer 10x (v1.7): list $23.09, paid $20.00, saved $3.09, 5,000 Oroberyl', () => {
    const p = purchase({ gameId: 'endfield', date: '2026-11-20', paidAmount: 2000, lines: [{ ...efLine('banner-10-pull'), name: 'Wild Roamer HH Bundle' }] })
    const a = purchaseAmounts(endfield, p)
    expect([a.list, a.spent, a.discount, a.currency]).toEqual([2309, 2000, 309, 5000])
  })

  it('1.7 Protocol Pass: list $13.64, paid $11.00, saved $2.64, 1,480 Oroberyl', () => {
    const p = purchase({ gameId: 'endfield', date: '2026-11-20', paidAmount: 1100, lines: [efLine('protocol-pass')] })
    const a = purchaseAmounts(endfield, p)
    expect([a.list, a.discount, a.currency]).toEqual([1364, 264, 1480])
  })

  it('Origeometry packs convert at 75 Oroberyl', () => {
    const set = endfield.catalog.find((x) => x.id === 'origeometry-21')!
    expect(grantsValue(endfield, lineGrants(set, 1, false))).toBe(1950)
    expect(grantsValue(endfield, lineGrants(set, 1, true))).toBe(3150)
    const truck = endfield.catalog.find((x) => x.id === 'origeometry-320')!
    expect(grantsValue(endfield, truck.grants)).toBe(30000)
    expect(truck.firstTimeGrants).toBeUndefined()
  })

  it('builds banner bundle names from the typed part', () => {
    const b = endfield.catalog.find((x) => x.id === 'banner-10-pull')!
    expect(eachTimeName(b, 'Wild Roamer')).toBe('Wild Roamer HH Bundle')
    expect(eachTimeName(b, ' Wild Roamer HH bundle ')).toBe('Wild Roamer HH Bundle')
    expect(eachTimeName(b, '')).toBe('Banner 10-pull bundle')
    expect(eachTimePart(b, 'Wild Roamer HH Bundle')).toBe('Wild Roamer')
    expect(eachTimePart(b, 'Banner 10-pull bundle')).toBe('')
  })

  it('keeps Arsenal Tickets apart from pulls', () => {
    const p = purchase({ gameId: 'endfield', date: '2026-05-20', lines: [efLine('protocol-flow'), efLine('arsenal-pack')] })
    const s = summarize(endfield, [p], { startDate: null, today: '2026-05-20' })
    expect(s.totals.currency).toBe(5000) // the 10 Temp HH Permits only
    expect(s.totals.otherCurrencies).toEqual({ arsenal: 3960 })
  })

  it('groups per-banner bundle names under one item in the summary', () => {
    const ps = ['Wolfpearl 10x HH', 'Verdance 10x HH'].map((name) =>
      purchase({ gameId: 'endfield', date: '2026-04-10', lines: [{ ...efLine('banner-10-pull'), name }] }),
    )
    const s = summarize(endfield, ps, { startDate: null, today: '2026-04-10' })
    expect(s.byItem).toHaveLength(1)
    expect(s.byItem[0].name).toBe('Banner 10-pull bundle')
    expect(s.byItem[0].count).toBe(2)
  })
})

describe('splitSpend (Endfield mixed bundles)', () => {
  it('splits the Protocol Flow Bundle by value: 5,000 Oroberyl of pulls vs 1,980 tickets x 3', () => {
    const flow = endfield.catalog.find((x) => x.id === 'protocol-flow')!
    const s = splitSpend(endfield, [flow.grants], 4199)
    // 5,000 / 10,940 = 45.7% to pulls, 5,940 / 10,940 = 54.3% to Arsenal Tickets
    expect(s.pulls).toBeCloseTo((4199 * 5000) / 10940)
    expect(s.other.arsenal).toBeCloseTo((4199 * 5940) / 10940)
  })
  it('puts a tickets-only pack fully on tickets and HI3 B-Chips on nothing', () => {
    const pack = endfield.catalog.find((x) => x.id === 'arsenal-pack')!
    expect(splitSpend(endfield, [pack.grants], 2099)).toEqual({ pulls: 0, other: { arsenal: 2099 } })
    expect(splitSpend(hi3, [{ bchip: 1980 }], 3899)).toEqual({ pulls: 0, other: {} })
  })
})
