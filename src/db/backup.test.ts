import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { addData, adoptOrphanItems, createSnapshot, deleteAllData, deleteGameData, exportData, importData, listSnapshots, parseBackup, restoreSnapshot } from './backup'
import type { Banner, Pull, Purchase } from './types'

const sample: Purchase = {
  id: 'p1',
  gameId: 'zzz',
  date: '2026-03-24',
  channelId: 'official-jpy',
  patch: '2.7',
  note: '',
  gift: false,
  paidAmount: 610,
  paidCurrency: 'JPY',
  fxRate: 0.0086,
  fxDate: '2026-03-24',
  fxFee: 0,
  bankAmount: 530,
  bonusGrants: {},
  lines: [
    {
      itemId: 'membership',
      name: 'Inter-Knot Membership',
      category: 'subscription',
      qty: 1,
      unitPrice: 679,
      firstTimeDouble: false,
      grants: { monochrome: 300, polychrome: 2700 },
    },
  ],
  createdAt: '2026-03-24T00:00:00Z',
  updatedAt: '2026-03-24T00:00:00Z',
}

beforeEach(async () => {
  await Promise.all([
    db.purchases.clear(),
    db.customItems.clear(),
    db.settings.clear(),
    db.snapshots.clear(),
    db.banners.clear(),
    db.pulls.clear(),
  ])
})

describe('backups', () => {
  it('round-trips data through export and import', async () => {
    await db.purchases.put(sample)
    await db.settings.put({ key: 'game.zzz.lastChannel', value: 'official-jpy' })
    const json = await exportData()
    await db.purchases.clear()
    await importData(json)
    expect(await db.purchases.get('p1')).toEqual(sample)
    expect((await db.settings.get('game.zzz.lastChannel'))?.value).toBe('official-jpy')
  })

  it('never exports the device-only backup folder handle', async () => {
    await db.settings.put({ key: 'backupDirHandle', value: { fake: true } })
    expect(await exportData()).not.toContain('backupDirHandle')
  })

  it('takes a restore point before importing, and can restore it', async () => {
    await db.purchases.put(sample)
    const empty = JSON.stringify({
      app: 'gacha-tracker',
      format: 1,
      exportedAt: '',
      purchases: [],
      customItems: [],
      settings: [],
    })
    await importData(empty)
    expect(await db.purchases.count()).toBe(0)
    const snap = await db.snapshots.orderBy('createdAt').last()
    expect(snap?.reason).toBe('Before import')
    await restoreSnapshot(snap!.id)
    expect(await db.purchases.get('p1')).toEqual(sample)
  })

  it('adds purchases without replacing, and skips ones already there', async () => {
    await db.purchases.put(sample)
    const file = (purchases: Purchase[]) =>
      JSON.stringify({ app: 'gacha-tracker', format: 2, kind: 'add', exportedAt: '', purchases, customItems: [], settings: [] })
    // Same purchase under another id (e.g. typed in by hand) is skipped; a new one is added.
    const other = { ...sample, id: 'x2', date: '2026-04-24' }
    expect(await addData(file([{ ...sample, id: 'x1' }, other]))).toMatchObject({ added: 1, skipped: 1 })
    expect(await db.purchases.count()).toBe(2)
    // Adding the same file again changes nothing.
    expect(await addData(file([{ ...sample, id: 'x1' }, other]))).toMatchObject({ added: 0, skipped: 2 })
    expect((await db.snapshots.orderBy('createdAt').last())?.reason).toBe('Before adding purchases')
  })

  it('round-trips banners and pulls, and adds them without doubling up', async () => {
    const banner: Banner = {
      id: 'b1',
      gameId: 'genshin',
      type: 'character',
      name: 'Furina',
      startDate: '2026-01-01',
      featured: ['Furina'],
      featuredMinor: ['Noelle'],
      startPity: 4,
      startGuaranteed: true,
      pulls: 160,
      createdAt: '',
      updatedAt: '',
    }
    const pull: Pull = { id: 'q1', gameId: 'genshin', bannerId: 'b1', n: 78, name: 'Furina', rarity: 5, kind: 'character', dupe: 1, createdAt: '' }
    await db.banners.put(banner)
    await db.pulls.put(pull)
    await importData(await exportData())
    expect(await db.pulls.get('q1')).toEqual(pull)
    // The same run under other ids (e.g. the sheet import added twice): the pull already there is
    // skipped, a new one is added to the run already in the app.
    const rosaria = { ...pull, id: 'z2', bannerId: 'other', n: 79, name: 'Rosaria', rarity: 4, dupe: undefined }
    const file = JSON.stringify({
      app: 'gacha-tracker',
      format: 4,
      kind: 'add',
      exportedAt: '',
      purchases: [],
      customItems: [],
      settings: [],
      banners: [{ ...banner, id: 'other' }],
      pulls: [{ ...pull, id: 'z1', bannerId: 'other' }, rosaria],
    })
    expect(await addData(file)).toMatchObject({ pullsAdded: 1, pullsSkipped: 1 })
    expect(await db.banners.count()).toBe(1)
    expect((await db.pulls.get('z2'))?.bannerId).toBe('b1')
  })

  it("deletes one game's data, keeps the others, and can be undone", async () => {
    const other = { ...sample, id: 'g1', gameId: 'genshin' as const }
    await db.purchases.bulkPut([sample, other])
    await db.settings.bulkPut([
      { key: 'game.zzz.startDate', value: '2024-07-04' },
      { key: 'game.genshin.startDate', value: '2025-09-10' },
      { key: 'customChannels', value: [] },
    ])
    expect(await deleteGameData('zzz', 'Zenless Zone Zero')).toBe(1)
    expect((await db.purchases.toArray()).map((p) => p.id)).toEqual(['g1'])
    expect((await db.settings.toArray()).map((s) => s.key).sort()).toEqual(['customChannels', 'game.genshin.startDate'])
    const snap = await db.snapshots.orderBy('createdAt').last()
    expect(snap?.reason).toBe('Before deleting Zenless Zone Zero data')
    await restoreSnapshot(snap!.id)
    expect(await db.purchases.get('p1')).toEqual(sample)
  })

  it('deletes everything, restore points included', async () => {
    await db.purchases.put(sample)
    await createSnapshot('Manual')
    await deleteAllData()
    expect(await db.purchases.count()).toBe(0)
    expect(await db.snapshots.count()).toBe(0)
  })

  it('turns items only found in purchases into custom items', async () => {
    const line = sample.lines[0]
    const gone = { ...line, itemId: 'bundle-4-pull', name: '4-pull bundle', category: 'bundle' as const, unitPrice: 679, qty: 2, grants: { 'master-tape': 8 } }
    await db.purchases.put({ ...sample, lines: [line, gone] })
    expect(await adoptOrphanItems()).toBe(1)
    expect(await db.customItems.get('bundle-4-pull')).toEqual({
      id: 'bundle-4-pull', gameId: 'zzz', name: '4-pull bundle', category: 'bundle', price: 679, grants: { 'master-tape': 4 },
    })
    expect(await adoptOrphanItems()).toBe(0) // already there
  })

  it('gives a rebuilt item a new id when another game already uses its id', async () => {
    // ZZZ's old 4-pull bundle is a saved item; an HSR purchase uses the same id for a different item.
    await db.customItems.put({ id: 'bundle-4-pull', gameId: 'zzz', name: '4-pull bundle', category: 'bundle', price: 679, grants: { 'master-tape': 4 } })
    const hsrLine = { ...sample.lines[0], itemId: 'bundle-4-pull', name: 'HSR 4 pulls', category: 'bundle' as const, unitPrice: 699, grants: { 'special-pass': 4 } }
    await db.purchases.put({ ...sample, id: 'h1', gameId: 'hsr', lines: [hsrLine] })
    expect(await adoptOrphanItems()).toBe(1)
    expect(await db.customItems.get('hsr-bundle-4-pull')).toMatchObject({ gameId: 'hsr', name: 'HSR 4 pulls', price: 699 })
    expect((await db.customItems.get('bundle-4-pull'))?.gameId).toBe('zzz')
    expect((await db.purchases.get('h1'))?.lines[0].itemId).toBe('hsr-bundle-4-pull')
    expect(await adoptOrphanItems()).toBe(0)
  })

  it('adds a file item under a new id when another game already uses its id', async () => {
    await db.customItems.put({ id: 'extra', gameId: 'zzz', name: 'ZZZ extra', category: 'bundle', price: 100, grants: {} })
    const item = { id: 'extra', gameId: 'hsr' as const, name: 'HSR extra', category: 'bundle' as const, price: 200, grants: { jade: 60 } }
    const p = { ...sample, id: 'h2', gameId: 'hsr' as const, lines: [{ ...sample.lines[0], itemId: 'extra', name: 'HSR extra', grants: { jade: 60 } }] }
    const file = { app: 'gacha-tracker', format: 2, kind: 'add', exportedAt: '2026-12-15T00:00:00Z', purchases: [p], customItems: [item], settings: [] }
    expect(await addData(JSON.stringify(file))).toMatchObject({ added: 1, skipped: 0 })
    expect(await db.customItems.get('hsr-extra')).toMatchObject({ gameId: 'hsr', name: 'HSR extra' })
    expect((await db.customItems.get('extra'))?.name).toBe('ZZZ extra')
    expect((await db.purchases.get('h2'))?.lines[0].itemId).toBe('hsr-extra')
  })

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('nope')).toThrow(/not valid JSON/)
    expect(() => parseBackup('{"app":"other"}')).toThrow(/doesn't look like/)
  })

  it('keeps at most 10 restore points', async () => {
    for (let i = 0; i < 12; i++) {
      await createSnapshot(`s${i}`)
      await new Promise((done) => setTimeout(done, 2)) // so each has its own time
    }
    expect(await db.snapshots.count()).toBe(10)
    expect((await listSnapshots()).map((s) => s.reason)).toEqual(['s11', 's10', 's9', 's8', 's7', 's6', 's5', 's4', 's3', 's2'])
  })

  it('lists restore points without their data, also a damaged one', async () => {
    await db.purchases.add(sample)
    await createSnapshot('Good')
    await db.snapshots.add({ id: 'old', createdAt: '2020-01-01T00:00:00Z', reason: 'Damaged', data: '{' })
    expect(await listSnapshots()).toEqual([
      { id: expect.any(String), createdAt: expect.any(String), reason: 'Good', purchases: 1 },
      { id: 'old', createdAt: '2020-01-01T00:00:00Z', reason: 'Damaged', purchases: 0 },
    ])
  })
})
