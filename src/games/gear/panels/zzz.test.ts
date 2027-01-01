import { expect, it } from 'vitest'
import { zzzGear as cfg } from '../zzz'
import type { Box } from '../../../calc/recruitscreen'
import { discLines, findBars, readDiscSlot, readDiscSubstat, zzzPanel } from './zzz'

const S = 4

it('reads a substat, and checks its value with the number behind the name', () => {
  expect(readDiscSubstat(cfg, 'CRIT Rate +1', '4.8%', S)).toEqual({ id: 'cr', value: 4.8 })
  expect(readDiscSubstat(cfg, 'Anomaly Proficiency +3', '36', S)).toEqual({ id: 'ap', value: 36 })
  expect(readDiscSubstat(cfg, 'HP', '112', S)).toEqual({ id: 'hp', value: 112 })
  expect(readDiscSubstat(cfg, 'HP +2', '9%', S)).toEqual({ id: 'hp%', value: 9 })
  expect(readDiscSubstat(cfg, 'ATK #1', '6%', S)).toEqual({ id: 'atk%', value: 6 }) // the sign read wrong
  expect(readDiscSubstat(cfg, 'ATK +1', '9%', S)).toBeNull()
  expect(readDiscSubstat(cfg, 'ATK', '6%', S)).toBeNull()
  expect(readDiscSubstat(cfg, 'ATK +1', '7%', S)).toBeNull()
  expect(readDiscSubstat(cfg, 'Set Effect', '', S)).toBeNull()
})

it('reads the slot from the end of the name', () => {
  expect(readDiscSlot('Freedom Blues [1]')).toBe('1')
  expect(readDiscSlot('Chained [ 2 ]')).toBe('2')
  expect(readDiscSlot('Fanged Metal (6)')).toBe('6')
  expect(readDiscSlot('Fanged Metal [7]')).toBeNull()
  expect(readDiscSlot('Fanged Metal')).toBeNull()
})

/** A panel with its level's bar at `y`: black bars on gray, with something white where the main stat's value is. */
function drawn(y: number, scale: number, { bar = 0, text = 255, substats = 4 } = {}) {
  const [width, height] = [Math.round(490 * scale), Math.round(810 * scale)]
  const data = new Uint8ClampedArray(width * height * 4).fill(40)
  const fill = (x: number, top: number, w: number, h: number, to: number) => {
    for (let r = Math.round(top * scale); r < Math.round((top + h) * scale); r++) for (let c = Math.round(x * scale); c < Math.round((x + w) * scale); c++) data.fill(to, (r * width + c) * 4, (r * width + c) * 4 + 3)
  }
  for (const [middle, w] of [[0, 389], [127, 485], ...[254, 324, 393, 462].slice(0, substats).map((m) => [m, 485]), [substats === 4 ? 585 : 515, 485]]) fill(4, y + middle - 29.5, w, 59, bar)
  fill(400, y + 117, 60, 20, text)
  return { data, width, height }
}

it.each([1, 0.75, 1.5])('finds the bars under a short and a long name, at size %s', (scale) => {
  for (const y of [109, 152]) expect(Math.abs(findBars(drawn(y, scale), scale)! - y * scale)).toBeLessThan(2)
  expect(findBars(drawn(109, scale, { substats: 3 }), scale)).not.toBeNull()
})

it.each([1, 0.75])("finds an A disc with two substats by its pink letter, and isn't as quick with others, at size %s", (scale) => {
  const picture = drawn(109, scale, { substats: 2 })
  expect(findBars(picture, scale)).toBeNull()
  for (let r = Math.round(90 * scale); r < 128 * scale; r++) for (let c = Math.round(14 * scale); c < 54 * scale; c++) picture.data.set(c % 3 ? [235, 100, 210] : [255, 240, 255], (r * picture.width + c) * 4)
  expect(zzzPanel.find(picture, scale)?.rarity).toBe(3)
})

it('waits until a disc has faded in', () => {
  expect(findBars(drawn(109, 1, { bar: 12, text: 210 }), 1)).toBeNull()
  expect(findBars(drawn(109, 1, { bar: 1, text: 205 }), 1)).toBeNull()
})

it('sees another disc by its value, and not a brighter background', () => {
  const at = { y: 109, rarity: S, scale: 1 }
  const before = drawn(109, 1)
  expect(zzzPanel.replaced(before, drawn(109, 1, { text: 0 }), at)).toBe(true)
  const brighter = { ...before, data: before.data.map((v) => (v === 40 ? 90 : v)) }
  expect(zzzPanel.replaced(before, brighter, at)).toBe(false)
  expect(discLines(109, 1).substats).toHaveLength(cfg.substatCount)
})

it('leaves out the tail of a letter in the line above "[2]"', async () => {
  const picture = drawn(152, 1)
  const white = (x: number, y: number, w: number, h: number) => {
    for (let r = y; r < y + h; r++) picture.data.fill(255, (r * 490 + x) * 4, (r * 490 + x + w) * 4)
  }
  white(7, 59, 70, 39) // "[2]"
  white(240, 50, 20, 11) // the "g" above it, going below the top of the line
  const boxes: Box[] = []
  const read = async (box: Box) => (boxes.push(box), '[2]')
  expect(await zzzPanel.slot({ cfg, at: { y: 152, rarity: S, scale: 1 }, picture, read, readPart: async () => null })).toBe('2')
  expect(boxes).toHaveLength(1)
  expect(boxes[0].x + boxes[0].w).toBeLessThan(100)
})
