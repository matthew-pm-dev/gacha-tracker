import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { findSimilarItems, resolveItems, officialPrice } from '../calc/items'
import { zzz } from '../games/zzz'
import { parseBackup } from './backup'
import { TrackerDB } from './db'

describe('channel rename (data format v2)', () => {
  it('upgrades data already stored in the browser', async () => {
    const name = 'upgrade-test'
    // Create a version-1 database the way the old app did.
    const old = new Dexie(name)
    old.version(1).stores({
      purchases: 'id, gameId, date, [gameId+date]',
      customItems: 'id, gameId',
      settings: 'key',
      fxRates: 'key',
      snapshots: 'id, createdAt',
    })
    await old.table('purchases').bulkPut([
      { id: 'a', gameId: 'zzz', date: '2026-01-01', channelId: 'official' },
      { id: 'b', gameId: 'zzz', date: '2026-01-02', channelId: 'official-jpy' },
      { id: 'c', gameId: 'zzz', date: '2026-01-03', channelId: 'lootbar' },
    ])
    await old.table('settings').bulkPut([
      { key: 'game.zzz.lastChannel', value: 'official-jpy' },
      { key: 'game.zzz.lastPaid', value: { 'official-jpy:JPY:membership': 610, 'lootbar:CAD:topup-6480': 10000 } },
    ])
    old.close()

    const db = new TrackerDB(name)
    const ps = await db.purchases.orderBy('id').toArray()
    expect(ps.map((p) => p.channelId)).toEqual(['ingame', 'topup-center', 'lootbar'])
    expect((await db.settings.get('game.zzz.lastChannel'))?.value).toBe('topup-center')
    expect((await db.settings.get('game.zzz.lastPaid'))?.value).toEqual({
      'topup-center:JPY:membership': 610,
      'lootbar:CAD:topup-6480': 10000,
    })
    db.close()
  })

  it('upgrades old backup files on import', () => {
    const file = parseBackup(
      JSON.stringify({
        app: 'gacha-tracker',
        format: 1,
        exportedAt: '',
        purchases: [],
        customItems: [],
        settings: [{ key: 'game.genshin.lastChannel', value: 'official' }],
      }),
    )
    expect(file.format).toBe(11) // upgraded through every step
    expect(file.pulls).toEqual([])
    expect(file.settings[0].value).toBe('ingame')
  })
})

describe('HI3 part 1 equipment banners (data format v5)', () => {
  const banner = (id: string, gameId: string, type: string, startDate: string) => ({
    id, gameId, type, startDate, name: id, featured: [], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: '', updatedAt: '',
  })
  const banners = [
    banner('old', 'hi3', 'equipment', '2023-05-18'),
    banner('new', 'hi3', 'equipment', '2024-02-29'),
    banner('suit', 'hi3', 'expansion', '2023-05-18'),
    banner('other', 'zzz', 'weapon', '2023-05-18'),
  ]
  const types = (list: { id: string; type: string }[]) => Object.fromEntries(list.map((b) => [b.id, b.type]))
  const want = { old: 'focused', new: 'equipment', suit: 'expansion', other: 'weapon' }

  it('get their own type in the browser', async () => {
    const name = 'upgrade-test-v5'
    const old = new Dexie(name)
    old.version(4).stores({
      purchases: 'id, gameId, date, [gameId+date]', customItems: 'id, gameId', settings: 'key', fxRates: 'key', snapshots: 'id, createdAt',
      banners: 'id, gameId, startDate', pulls: 'id, gameId, bannerId',
    })
    await old.table('banners').bulkPut(banners)
    old.close()
    const db = new TrackerDB(name)
    expect(types(await db.banners.toArray())).toEqual(want)
    db.close()
  })

  it('and in older backup files', () => {
    const file = parseBackup(JSON.stringify({ app: 'gacha-tracker', format: 4, exportedAt: '', purchases: [], customItems: [], settings: [], banners, pulls: [] }))
    expect(types(file.banners)).toEqual(want)
  })
})

describe('official prices per currency', () => {
  it('has HoYo JPY prices matching real purchases', () => {
    const items = resolveItems(zzz, [], { priceOverrides: {}, hiddenItems: [] })
    const get = (id: string) => items.find((i) => i.id === id)!
    expect(officialPrice(get('membership'), 'JPY')).toBe(610)
    expect(officialPrice(get('topup-6480'), 'JPY')).toBe(12000)
    expect(officialPrice(get('membership'), 'CAD')).toBe(679)
    expect(officialPrice(get('bundle-7-day-ticket'), 'JPY')).toBeUndefined()
  })

  it('applies per-currency overrides without touching other currencies', () => {
    const items = resolveItems(zzz, [], {
      priceOverrides: { membership: 699, 'membership:JPY': 650, 'bundle-7-day-ticket:JPY': 1100 },
      hiddenItems: [],
    })
    const m = items.find((i) => i.id === 'membership')!
    expect(m.price).toBe(699)
    expect(m.defaultPrice).toBe(679)
    expect(m.otherPrices).toEqual({ JPY: 650, USD: 499 })
    expect(officialPrice(items.find((i) => i.id === 'bundle-7-day-ticket')!, 'JPY')).toBe(1100)
  })
})

describe('findSimilarItems', () => {
  const names = (draft: Parameters<typeof findSimilarItems>[1]) => findSimilarItems(zzz.catalog, draft).map((i) => i.id)

  it('matches names ignoring case, spaces and punctuation', () => {
    expect(names({ name: '10 Pull Bundle', price: null, grants: {} })).toEqual(['bundle-10-pull'])
  })
  it('matches when one name contains the other', () => {
    expect(names({ name: 'inter-knot membership card', price: null, grants: {} })).toEqual(['membership'])
  })
  it('matches the same price giving the same currency under a different name', () => {
    expect(names({ name: 'Tape pack', price: 1999, grants: { 'master-tape': 10 } })).toEqual(['bundle-10-pull'])
  })
  it('does not flag genuinely new items', () => {
    expect(names({ name: 'Anniversary gift box', price: 2999, grants: { polychrome: 2000 } })).toEqual([])
  })
  it('ignores very short names', () => {
    expect(names({ name: 'p', price: null, grants: {} })).toEqual([])
  })
})
