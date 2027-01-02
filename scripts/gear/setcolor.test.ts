import { describe, expect, it } from 'vitest'
import { toOklch } from './color.ts'
import type { Pixels } from './png.ts'
import { PLAIN, setColor, tonedDown } from './setcolor.ts'

type RGB = [number, number, number]
/** A picture with so many pixels of each color. */
const picture = (...parts: [RGB, number][]): Pixels => {
  const rgba = parts.flatMap(([color, n]) => Array.from({ length: n }, () => [...color, 255]).flat())
  return { width: rgba.length / 4, height: 1, rgba: new Uint8Array(rgba) }
}
const GOLD: RGB = [215, 154, 75]
const BLUE: RGB = [60, 110, 200]
const RED: RGB = [200, 50, 50]
const GRAY: RGB = [120, 120, 120]
const hueOf = (hex: string) => toOklch(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB))

describe('setColor', () => {
  it('prefers a color that can be seen over the gold most sets have', () => {
    const blue = toOklch(...BLUE).h
    expect(Math.abs(hueOf(setColor([picture([GOLD, 80], [BLUE, 20])])).h - blue)).toBeLessThan(4)
  })
  it('looks at all pieces together', () => {
    const red = toOklch(...RED).h
    expect(Math.abs(hueOf(setColor([picture([BLUE, 10]), picture([RED, 60])])).h - red)).toBeLessThan(4)
  })
  it('keeps away from the 5-star color when there is only gold', () => {
    const { h, c } = hueOf(setColor([picture([GOLD, 100])]))
    expect(Math.abs(h - toOklch(...GOLD).h)).toBeLessThan(4)
    expect(c).toBeLessThan(0.07)
  })
  it('has a plain color for gray art', () => {
    expect(setColor([picture([GRAY, 50])])).toBe(PLAIN)
    expect(setColor([])).toBe(PLAIN)
  })
  it('only tones down what is close to gold', () => {
    expect(hueOf(tonedDown(0.12, 260)).c).toBeGreaterThan(0.11)
    expect(hueOf(tonedDown(0.11, 72)).c).toBeLessThan(0.07)
  })
})
