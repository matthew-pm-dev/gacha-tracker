import { describe, expect, it } from 'vitest'
import { findTagButtons, keepDigits, pickedButtons, timerBox, type Box } from './recruitscreen'

const W = 1000
const H = 560
const BUTTONS: Box[] = [
  [313, 281], [431, 281], [548, 281], [313, 332], [431, 332],
].map(([x, y]) => ({ x, y, w: 102, h: 33 }))

/** A light screen with colored boxes on it. */
function picture(boxes: (Box & { color?: [number, number, number] })[]): Uint8ClampedArray {
  const px = new Uint8ClampedArray(W * H * 4).fill(220)
  for (const b of boxes)
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++) px.set(b.color ?? [49, 49, 49], (y * W + x) * 4)
  return px
}
const find = (boxes: Parameters<typeof picture>[0], last?: Box[]) => findTagButtons(picture(boxes), W, H, last)
// The timer's arrows are the same size as the tags, two in a row above and below the time.
const ARROWS: Box[] = [[317, 117], [433, 117], [316, 220], [431, 220]].map(([x, y]) => ({ x, y, w: 102, h: 34 }))

describe('findTagButtons', () => {
  it('finds the tags, not the arrows above them', () => {
    expect(find([...ARROWS, ...BUTTONS])).toEqual(BUTTONS)
  })
  it('finds picked tags, which are blue', () => {
    expect(find(BUTTONS.map((b, i) => (i % 2 ? b : { ...b, color: [0, 152, 220] })))).toEqual(BUTTONS)
  })
  it('finds nothing on another screen', () => {
    expect(find(ARROWS)).toBeNull()
    expect(find([], BUTTONS)).toBeNull()
  })
  it('remembers where they were while one is covered', () => {
    const covered = BUTTONS.filter((_, i) => i !== 1)
    expect(find(covered)).toBeNull()
    expect(find(covered, BUTTONS)).toEqual(BUTTONS)
  })
})

describe('timerBox', () => {
  it('is between the arrows', () => {
    const box = timerBox(BUTTONS)
    expect(box.y).toBeGreaterThan(ARROWS[0].y + ARROWS[0].h)
    expect(box.y + box.h).toBeLessThan(ARROWS[2].y)
    expect(box.x).toBeGreaterThan(ARROWS[2].x)
  })
})

describe('keepDigits', () => {
  const [w, h] = [200, 100]
  const shapes: [x: number, y: number, w: number, h: number][] = [
    [20, 20, 30, 65], // two digits
    [120, 20, 30, 65],
    [80, 40, 6, 6], // half a colon
    [170, 60, 5, 4], // dust
    [60, 0, 90, 5], // the edge of an arrow
  ]
  it('drops everything that is not a digit', () => {
    const px = new Uint8ClampedArray(w * h * 4).fill(240)
    for (const [x, y, sw, sh] of shapes) for (let b = y; b < y + sh; b++) for (let a = x; a < x + sw; a++) px.set([45, 45, 45], (b * w + a) * 4)
    expect(keepDigits(px, w, h)).toEqual([{ x: 20, w: 30 }, { x: 120, w: 30 }])
    const at = (x: number, y: number) => px[(y * w + x) * 4]
    expect([at(30, 50), at(130, 50)]).toEqual([0, 0])
    expect([at(82, 42), at(172, 62), at(100, 2)]).toEqual([255, 255, 255])
  })
})

describe('pickedButtons', () => {
  it('tells the blue ones from the dark ones', () => {
    const px = picture(BUTTONS.map((b, i) => (i === 1 || i === 4 ? { ...b, color: [0, 152, 220] } : b)))
    expect(pickedButtons(px, W, BUTTONS)).toEqual([false, true, false, false, true])
  })
  it('still can when something covers part of one', () => {
    const [first, ...rest] = BUTTONS
    const px = picture([{ ...first, color: [0, 152, 220] }, ...rest, { ...first, w: 40, color: [150, 150, 150] }])
    expect(pickedButtons(px, W, BUTTONS)).toEqual([true, false, false, false, false])
  })
})
