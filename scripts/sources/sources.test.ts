import { expect, it } from 'vitest'
import { judge, looksRight } from './sources.ts'

it('warns only once a site has been gone for a week', () => {
  expect(judge(true, '2030-01-01', '2030-01-20')).toEqual({ lastGood: '2030-01-20', days: 0, gone: false })
  expect(judge(false, '2030-01-01', '2030-01-07')).toEqual({ lastGood: '2030-01-01', days: 6, gone: false })
  expect(judge(false, '2030-01-01', '2030-01-08')).toEqual({ lastGood: '2030-01-01', days: 7, gone: true })
  expect(judge(false, '2029-12-28', '2030-01-08').days).toBe(11)
})

it('counts from today when it no longer knows when the site last worked', () => {
  for (const lost of ['', 'nonsense', '2031-01-01']) expect(judge(false, lost, '2030-01-08')).toEqual({ lastGood: '2030-01-08', days: 0, gone: false })
})

it("doesn't take just any answer for the site", () => {
  expect(looksRight({ zzz: { live: '3.4' } }, { 1011: { en: 'Anby' } })).toBe(true)
  expect(looksRight({ zzz: {} }, { 1011: { en: 'Anby' } })).toBe(false)
  expect(looksRight({ zzz: { live: '3.4' } }, {})).toBe(false)
  expect(looksRight(null, null)).toBe(false)
})
