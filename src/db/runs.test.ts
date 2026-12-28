import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { addData, exportData, parseBackup } from './backup'
import { dropEmptyRun, mergeRuns, saveRun, splitRun } from './runs'
import { getGameSetting } from './settings'
import type { Banner } from './types'

const run: Banner = {
  id: 'r1',
  gameId: 'zzz',
  type: 'character',
  name: 'Someone',
  startDate: '2026-01-01',
  featured: ['Someone'],
  featuredMinor: [],
  startPity: 12,
  startGuaranteed: false,
  pulls: 0,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

beforeEach(async () => {
  await Promise.all([db.banners.clear(), db.pulls.clear()])
})

describe('live logging: banners with nothing pulled on them', () => {
  it('saves a new run with its first pulls', async () => {
    await saveRun(run, { pulls: 10 })
    expect(await db.banners.get('r1')).toMatchObject({ pulls: 10, startPity: 12 })
  })

  it('keeps what is saved when the copy passed in is older', async () => {
    await saveRun(run, { pulls: 10 })
    await saveRun(run)
    expect((await db.banners.get('r1'))?.pulls).toBe(10)
  })

  it('drops a run once its pulls are undone, but not while any are left', async () => {
    await saveRun(run, { pulls: 1 })
    await dropEmptyRun('r1')
    expect(await db.banners.count()).toBe(1)
    await saveRun(run, { pulls: 0 })
    await dropEmptyRun('r1')
    expect(await db.banners.count()).toBe(0)
  })

  it('keeps a run that only has logged free pulls', async () => {
    await saveRun(run)
    await db.pulls.put({ id: 'p1', gameId: 'zzz', bannerId: 'r1', n: 0, free: true, name: 'Someone', rarity: 5, kind: 'character', createdAt: '' })
    await dropEmptyRun('r1')
    expect(await db.banners.count()).toBe(1)
  })
})

describe('merging a banner that was gone back to', () => {
  const second: Banner = { ...run, id: 'r2', startPity: 40, pulls: 5, createdAt: '2026-01-02T00:00:00Z' }
  const pull = (id: string, bannerId: string, n: number) => ({ id, gameId: 'zzz' as const, bannerId, n, name: 'Someone', rarity: 4, kind: 'character' as const, createdAt: id })
  beforeEach(async () => {
    await db.snapshots.clear()
    await db.banners.bulkPut([{ ...run, pulls: 20 }, second])
    await db.pulls.bulkPut([pull('p1', 'r1', 3), pull('p2', 'r2', 4)])
  })

  it('makes one entry after a restore point', async () => {
    expect(await mergeRuns(['r1', 'r2'])).toBe(true)
    expect(await db.banners.toArray()).toMatchObject([{ id: 'r1', pulls: 25, startPity: 12, joined: [{ id: 'r2', after: 20, startPity: 40 }] }])
    expect((await db.pulls.toArray()).map((p) => [p.bannerId, p.n])).toEqual([['r1', 3], ['r1', 24]])
    // Switching back and forth doesn't push out the other restore points.
    await splitRun('r1')
    await mergeRuns(['r1', 'r2'])
    expect((await db.snapshots.toArray()).map((s) => s.reason)).toEqual(['Before merging entries of a banner'])
  })

  it('can be shown in parts again later, and is then not offered anymore', async () => {
    await mergeRuns(['r1', 'r2'], true)
    expect(await db.snapshots.count()).toBe(0)
    await saveRun((await db.banners.get('r1'))!, { pulls: 27 })
    expect(await splitRun('r1')).toEqual(['r1', 'r2'])
    expect((await db.banners.toArray()).map((b) => [b.id, b.pulls, b.startPity, b.joined])).toEqual([['r1', 20, 12, undefined], ['r2', 7, 40, undefined]])
    expect((await db.pulls.toArray()).map((p) => [p.bannerId, p.n])).toEqual([['r1', 3], ['r2', 4]])
    expect(await getGameSetting('zzz', 'pullsKeptApart')).toEqual(['r1'])
    expect(await splitRun('r1')).toEqual(['r1'])
  })

  it('does nothing when one of them is gone by then', async () => {
    await db.banners.delete('r2')
    expect(await mergeRuns(['r1', 'r2'])).toBe(false)
    expect(await db.banners.get('r1')).toEqual({ ...run, pulls: 20 })
  })

  it('a file keeps entries apart, and one from before the merge adds nothing twice', async () => {
    const file = (await exportData()).replace('"app"', '"kind":"add","app"')
    await mergeRuns(['r1', 'r2'])
    const merged = await db.banners.toArray()
    expect(parseBackup(await exportData()).banners).toEqual(merged) // the merged parts survive a backup
    expect(await addData(file)).toMatchObject({ pullsAdded: 0 })
    expect(await db.banners.toArray()).toEqual(merged)
    await db.pulls.delete('p2')
    await addData(file)
    expect(await db.pulls.get('p2')).toMatchObject({ bannerId: 'r1', n: 24 })
    await Promise.all([db.banners.clear(), db.pulls.clear()])
    await addData(file)
    expect((await db.pulls.toArray()).map((p) => [p.bannerId, p.n])).toEqual([['r1', 3], ['r2', 4]])
  })
})
