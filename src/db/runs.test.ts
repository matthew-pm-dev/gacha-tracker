import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { dropEmptyRun, saveRun } from './runs'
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
