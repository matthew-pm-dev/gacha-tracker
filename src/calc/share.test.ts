import { describe, expect, it } from 'vitest'
import { zzz } from '../games/zzz'
import { VERSIONS } from '../games/versions'
import { ALL_SECTIONS, buildShare, convertOverview, decodeShare, encodeShare, isOverview, type SharedOverview } from './share'
import { summarize } from './summary'
import type { Purchase } from '../db/types'

const p = (date: string, itemId: string, paid: number, patch = ''): Purchase => {
  const item = zzz.catalog.find((i) => i.id === itemId)!
  return {
    id: date + itemId, gameId: 'zzz', date, channelId: 'lootbar', patch, note: 'private note', gift: false,
    paidAmount: paid, paidCurrency: 'CAD', fxRate: null, fxDate: null, fxFee: 0, bankAmount: null, bonusGrants: {},
    lines: [{ itemId, name: item.name, category: item.category, qty: 1, unitPrice: item.price, firstTimeDouble: false, grants: item.grants }],
    createdAt: '', updatedAt: '',
  }
}

describe('share snapshot', () => {
  const ps = [p('2026-10-21', 'membership', 543, '3.3'), p('2026-11-21', 'bundle-10-pull', 1666), p('2026-07-28', 'topup-6480', 10368, '3.1')]
  const s = summarize(zzz, ps, { startDate: null, today: '2026-12-15' })
  const opts = { taken: '2026-12-15', sections: ALL_SECTIONS, channelName: () => 'Lootbar', versions: VERSIONS.zzz }

  it('round-trips through the link and keeps the numbers', async () => {
    const data = buildShare(zzz, s, opts)
    const code = await encodeShare(data)
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(await decodeShare(code)).toEqual(data)
    expect(data.totals.b).toEqual([3, 543 + 1666 + 10368, s.totals.list, s.totals.discount, s.totals.currency])
    expect(data.patches!.map((x) => x.slice(0, 2))).toEqual([['3.3', 2], ['3.1', 1]]) // blank patch filled from the date
  })

  it('leaves out the sections not chosen, and never includes notes or dates of purchases', async () => {
    const data = buildShare(zzz, s, { ...opts, sections: { items: true, channels: false, patches: false, months: false } })
    expect(data.channels).toBeUndefined()
    expect(data.months).toBeUndefined()
    expect(JSON.stringify(data)).not.toContain('private note')
    expect(JSON.stringify(data)).not.toContain('2026-11-21')
  })

  it('round-trips an Overview snapshot', async () => {
    const data: SharedOverview = {
      v: 1, kind: 'overview', taken: '2026-12-15', spent: 751867, saved: 18812,
      perDay: [417, 1804, '2022-01-07'], rate: [165, 182, 30019],
      games: [['genshin', 181939, 101, 1804, 281880, 1762], ['hi3', 400768, 234, 1713, 301740, 1078]],
    }
    const back = await decodeShare(await encodeShare(data))
    expect(isOverview(back)).toBe(true)
    expect(back).toEqual(data)
  })

  it('converts the Overview’s money to another currency at one rate, and nothing else', async () => {
    const data: SharedOverview = {
      v: 1, kind: 'overview', taken: '2026-12-15', spent: 100000, saved: 2000,
      perDay: [417, 1804, '2022-01-07'], rate: [165, 182, 30019],
      games: [['hi3', 100000, 234, 1713, 301740, 1078]],
    }
    const usd = convertOverview(data, 'USD', 0.7, '2026-12-15')
    expect(usd).toEqual({
      ...data, fx: ['USD', 0.7, '2026-12-15'], spent: 70000, saved: 1400,
      perDay: [292, 1804, '2022-01-07'], rate: [115, 182, 21013], // 1.65 × 0.7 = 1.1549… → 115
      games: [['hi3', 70000, 164, 1713, 301740, 1078]],
    })
    // Yen has no cents: $1,000.00 at 110 = ¥110,000.
    expect(convertOverview(data, 'JPY', 110, '2026-12-15').spent).toBe(110000)
    expect(convertOverview(data, 'CAD', 1, '2026-12-15')).toBe(data)
    expect(await decodeShare(await encodeShare(usd))).toEqual(usd)
  })

  it('rejects damaged links', async () => {
    await expect(decodeShare('not-a-snapshot')).rejects.toThrow()
  })
})
