import { describe, expect, it } from 'vitest'
import { VERSIONS } from '../games/versions'
import { patchOn, versionIndex, type VersionList, nextPatch } from './patches'

const list: VersionList = [
  ['1.0', '2024-07-04'],
  ['1.1', '2024-08-14'],
  ['1.2', '2024-09-25'],
]

describe('patchOn', () => {
  it('finds the version live on a date, counting the launch day', () => {
    expect(patchOn(list, '2024-08-13')).toBe('1.0')
    expect(patchOn(list, '2024-08-14')).toBe('1.1')
    expect(patchOn(list, '2024-10-01')).toBe('1.2')
  })
  it('gives nothing before the first version or for games without a list', () => {
    expect(patchOn(list, '2024-07-03')).toBeNull()
    expect(patchOn(undefined, '2024-07-04')).toBeNull()
  })
  it('stops guessing once the last known version is overdue for a successor', () => {
    expect(patchOn(list, '2024-11-26')).toBe('1.2') // 62 days in
    expect(patchOn(list, '2024-11-27')).toBeNull() // 63 days: a new version is surely out
  })
  it('matches the real ZZZ and Genshin lists', () => {
    expect(patchOn(VERSIONS.zzz, '2026-03-24')).toBe('2.7')
    expect(patchOn(VERSIONS.genshin, '2025-12-15')).toBe('Luna III')
    expect(patchOn(VERSIONS.hi3, '2025-01-09')).toBe('8.0')
  })
  it('keeps every list in date order', () => {
    for (const versions of Object.values(VERSIONS)) {
      const dates = versions.map((v) => v[1])
      expect(dates).toEqual([...dates].sort())
    }
  })
})

describe('versionIndex', () => {
  it('orders Genshin Luna versions between 5.8 and 7.0', () => {
    const g = VERSIONS.genshin
    expect(versionIndex(g, 'Luna I')).toBeGreaterThan(versionIndex(g, '5.8'))
    expect(versionIndex(g, '7.0')).toBeGreaterThan(versionIndex(g, 'Luna VIII'))
  })
})

describe('nextPatch', () => {
  const list: [string, string][] = [['1.0', '2030-01-01'], ['1.1', '2030-02-12'], ['1.2', '2030-03-26'], ['1.3', '2030-05-14']]
  it('uses the date in the list when there is one', () => {
    expect(nextPatch(list, '2030-05-01')).toEqual({ date: '2030-05-14', estimated: false })
  })
  it('estimates from how long the last ones ran, until that has passed', () => {
    expect(nextPatch(list, '2030-05-14')).toEqual({ date: '2030-06-25', estimated: true })
    expect(nextPatch(list, '2030-06-25')).toBeNull()
    expect(nextPatch(undefined, '2030-06-25')).toBeNull()
  })
})
