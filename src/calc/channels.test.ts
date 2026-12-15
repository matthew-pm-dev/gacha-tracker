import { describe, expect, it } from 'vitest'
import { zzz } from '../games/zzz'
import { channelKey, channelLabel, channelList, findChannelByName, type CustomChannel } from './channels'

const saved: CustomChannel[] = [
  { id: 'ch-1', name: 'Codashop', defaultCurrency: 'CAD' },
  { id: 'ch-2', name: 'Old site', defaultCurrency: 'USD', hidden: true },
]

describe('channelList', () => {
  it('puts saved channels before "Other" and leaves out hidden ones', () => {
    const ids = channelList(zzz, saved).map((c) => c.id)
    expect(ids).toEqual(['ingame', 'topup-center', 'lootbar', 'ldshop', 'ch-1', 'other'])
  })
  it('keeps a hidden channel when editing a purchase that uses it', () => {
    expect(channelList(zzz, saved, 'ch-2').map((c) => c.id)).toContain('ch-2')
  })
})

describe('channel keys and labels', () => {
  it('groups unsaved "Other" purchases by the source typed', () => {
    expect(channelKey({ channelId: 'other', otherSource: 'SEAGM' })).toBe('other:SEAGM')
    expect(channelKey({ channelId: 'other' })).toBe('other')
    expect(channelKey({ channelId: 'lootbar', otherSource: 'ignored' })).toBe('lootbar')
  })
  it('labels game, saved, hidden and typed channels', () => {
    expect(channelLabel(zzz, saved, 'topup-center')).toBe('HoYoverse Top-Up Center')
    expect(channelLabel(zzz, saved, 'ch-1')).toBe('Codashop')
    expect(channelLabel(zzz, saved, 'ch-2')).toBe('Old site')
    expect(channelLabel(zzz, saved, 'other:SEAGM')).toBe('SEAGM')
  })
})

describe('findChannelByName', () => {
  it('spots a source that is already in the list', () => {
    const list = channelList(zzz, saved)
    expect(findChannelByName(list, 'lootbar')?.id).toBe('lootbar')
    expect(findChannelByName(list, 'Coda Shop')?.id).toBe('ch-1')
    expect(findChannelByName(list, 'SEAGM')).toBeUndefined()
    expect(findChannelByName(list, 'other')).toBeUndefined()
  })
})
