import { expect, it } from 'vitest'
import { toPgm } from './pgm'

it('writes the size, then one gray value per pixel', () => {
  const file = toPgm(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 100, 100, 100, 0, 255, 0, 0, 255]), 1, 4)
  const head = 'P5\n1 4\n255\n'
  expect(new TextDecoder().decode(file.slice(0, head.length))).toBe(head)
  expect([...file.slice(head.length)]).toEqual([0, 255, 100, 77])
})
