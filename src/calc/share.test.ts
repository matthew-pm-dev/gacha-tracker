import { describe, expect, it } from 'vitest'
import { zzz } from '../games/zzz'
import { VERSIONS } from '../games/versions'
import { ALL_SECTIONS, buildShare, decodeShare, encodeShare } from './share'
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

  it('rejects damaged links', async () => {
    await expect(decodeShare('not-a-snapshot')).rejects.toThrow()
  })
})
