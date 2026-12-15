import { describe, expect, it } from 'vitest'
import { allocate, convert, formatMoney, parseAmount, toInputString } from './money'

describe('parseAmount', () => {
  it('parses CAD to cents', () => {
    expect(parseAmount('6.79', 'CAD')).toBe(679)
    expect(parseAmount('$1,112.44', 'CAD')).toBe(111244)
    expect(parseAmount('5', 'CAD')).toBe(500)
  })
  it('parses JPY with no decimals', () => {
    expect(parseAmount('610', 'JPY')).toBe(610)
    expect(parseAmount('¥12,000', 'JPY')).toBe(12000)
  })
  it('rejects junk', () => {
    expect(parseAmount('', 'CAD')).toBeNull()
    expect(parseAmount('abc', 'CAD')).toBeNull()
    expect(parseAmount('-5', 'CAD')).toBeNull()
  })
})

describe('convert', () => {
  it('converts JPY to CAD cents', () => {
    // ¥610 at 0.0085967 = $5.244
    expect(convert(610, 'JPY', 'CAD', 0.0085967)).toBe(524)
  })
  it('is a no-op for the same currency', () => {
    expect(convert(679, 'CAD', 'CAD', 2)).toBe(679)
  })
})

describe('allocate', () => {
  it('splits exactly by list price (Endfield sheet: $30.61 paid for two items together)', () => {
    // Pass $13.64 list and Qingbo bundle $23.09 list paid together for $30.61.
    const parts = allocate(3061, [1364, 2309])
    expect(parts.reduce((a, b) => a + b, 0)).toBe(3061)
    expect(parts).toEqual([1137, 1924])
  })
  it('never loses a cent', () => {
    const parts = allocate(100, [1, 1, 1])
    expect(parts).toEqual([34, 33, 33])
  })
  it('splits evenly when all weights are zero', () => {
    expect(allocate(10, [0, 0])).toEqual([5, 5])
  })
})

describe('formatting', () => {
  it('formats money', () => {
    expect(formatMoney(679, 'CAD')).toBe('$6.79')
    expect(formatMoney(12000, 'JPY')).toBe('¥12,000')
  })
  it('round-trips input strings', () => {
    expect(toInputString(679, 'CAD')).toBe('6.79')
    expect(toInputString(610, 'JPY')).toBe('610')
  })
})
