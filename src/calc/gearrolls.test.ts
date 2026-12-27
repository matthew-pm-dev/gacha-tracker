import { expect, it } from 'vitest'
import { genshinGear as cfg } from '../games/gear/genshin'
import { rollSplit } from './gear'
import { recommendedLines } from './gearscreen'

it('works out how many rolls each substat got', () => {
  const split = (stars: number, ...list: [string, number][]) => rollSplit(cfg, list.map(([id, value]) => ({ id, value })), stars)
  expect(split(5, ['cr', 10.5], ['cd', 21], ['em', 42], ['def%', 5.1])).toEqual([3, 3, 2, 1])
  // Some values can come from two numbers of rolls. Together they still have to be possible.
  expect(split(5, ['cd', 15.5], ['hp', 299], ['atk', 19], ['er', 22.7])?.reduce((a, b) => a + b)).toBeLessThanOrEqual(9)
  expect(split(5, ['cr', 3.9], ['cd', 7.8], ['em', 23], ['er', 6.5])).toBeNull()
  expect(split(3, ['cr', 3.9])).toBeNull()
})

it('sees which substats have the lighter bar behind them', () => {
  const [width, height, starsY] = [570, 640, 330]
  const rgba = new Uint8ClampedArray(width * height * 4)
  // A background that gets lighter downwards, with bars on the first and third line.
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const bar = [111, 202].some((m) => Math.abs(y - starsY - m) < 19)
      rgba.fill(60 + y / 10 + (bar ? 31 : 0), (y * width + x) * 4, (y * width + x) * 4 + 3)
    }
  expect(recommendedLines(rgba, width, height, starsY, 1)).toEqual([true, false, true, false])
})
