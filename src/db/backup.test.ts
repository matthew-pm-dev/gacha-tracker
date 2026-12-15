import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { addData, adoptOrphanItems, createSnapshot, deleteAllData, deleteGameData, exportData, importData, parseBackup, restoreSnapshot } from './backup'
import type { Purchase } from './types'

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
  await Promise.all([db.purchases.clear(), db.customItems.clear(), db.settings.clear(), db.snapshots.clear()])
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
    expect(await addData(file([{ ...sample, id: 'x1' }, other]))).toEqual({ added: 1, skipped: 1 })
    expect(await db.purchases.count()).toBe(2)
    // Adding the same file again changes nothing.
    expect(await addData(file([{ ...sample, id: 'x1' }, other]))).toEqual({ added: 0, skipped: 2 })
    expect((await db.snapshots.orderBy('createdAt').last())?.reason).toBe('Before adding purchases')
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
    expect(await addData(JSON.stringify(file))).toEqual({ added: 1, skipped: 0 })
    expect(await db.customItems.get('hsr-extra')).toMatchObject({ gameId: 'hsr', name: 'HSR extra' })
    expect((await db.customItems.get('extra'))?.name).toBe('ZZZ extra')
    expect((await db.purchases.get('h2'))?.lines[0].itemId).toBe('hsr-extra')
  })

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('nope')).toThrow(/not valid JSON/)
    expect(() => parseBackup('{"app":"other"}')).toThrow(/doesn't look like/)
  })

  it('keeps at most 10 restore points', async () => {
    for (let i = 0; i < 12; i++) await createSnapshot(`s${i}`)
    expect(await db.snapshots.count()).toBe(10)
  })
})
