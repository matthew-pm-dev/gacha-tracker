import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { buttonColor, hexOf, toOklch } from './color.ts'
import { readPng } from './png.ts'

/** A PNG with 4 bytes per pixel, each row saved with the filter given for it. */
function png(rows: number[][], filters: number[], colors = 6) {
  const part = (type: string, data: Buffer) => Buffer.concat([Buffer.from([0, 0, 0, data.length]), Buffer.from(type), data, Buffer.alloc(4)])
  const paeth = (a: number, b: number, c: number) => [a, b, c].reduce((best, v) => (Math.abs(a + b - c - v) < Math.abs(a + b - c - best) ? v : best))
  const saved = rows.map((row, y) => [
    filters[y],
    ...row.map((v, i) => {
      const a = row[i - 4] ?? 0
      const b = rows[y - 1]?.[i] ?? 0
      const c = rows[y - 1]?.[i - 4] ?? 0
      return (v - [0, a, b, (a + b) >> 1, paeth(a, b, c)][filters[y]]) & 255
    }),
  ])
  const head = Buffer.from([0, 0, 0, rows[0].length / 4, 0, 0, 0, rows.length, 8, colors, 0, 0, 0])
  return Buffer.concat([Buffer.from([137]), Buffer.from('PNG\r\n\x1a\n', 'latin1'), part('IHDR', head), part('IDAT', deflateSync(Buffer.from(saved.flat()))), part('IEND', Buffer.alloc(0))])
}

describe('readPng', () => {
  it('reads rows saved in any of the five ways', () => {
    const rows = [0, 1, 2, 3, 4].map((y) => Array.from({ length: 12 }, (_, i) => (i * 37 + y * 91 + i * y * 13) % 256))
    expect([...readPng(png(rows, [0, 1, 2, 3, 4])).rgba]).toEqual(rows.flat())
    expect([...readPng(png(rows, [4, 3, 4, 1, 2])).rgba]).toEqual(rows.flat())
  })
  it('refuses kinds it does not know', () => {
    expect(() => readPng(png([[1, 2, 3, 4]], [0], 3))).toThrow('PNG')
  })
})

describe('buttonColor', () => {
  const picture = (...parts: [number, number, number, number][]) => ({ width: 1, height: 1, rgba: Uint8Array.from(parts.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat())) })
  const read = (hex: string) => toOklch(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5), 16))
  it('converts there and back', () => {
    const { l, c, h } = toOklch(106, 169, 255)
    expect(hexOf(l, c, h)).toBe('#6aa9ff')
  })
  it('takes the hue there is most of, as light for every picture', () => {
    const red = toOklch(150, 20, 30).h
    for (const [r, g, b] of [[150, 20, 30], [20, 40, 120], [30, 110, 40], [240, 210, 90]] as const) {
      const color = read(buttonColor(picture([r, g, b, 60], [128, 128, 128, 40])))
      expect(color.l).toBeCloseTo(0.82, 2)
      expect(Math.abs(((color.h - toOklch(r, g, b).h + 540) % 360) - 180)).toBeLessThan(4)
    }
    expect(Math.abs(((read(buttonColor(picture([150, 20, 30, 60], [20, 40, 120, 15]))).h - red + 540) % 360) - 180)).toBeLessThan(4)
  })
  it('stays gray for a gray picture', () => {
    expect(read(buttonColor(picture([90, 90, 90, 50]))).c).toBeLessThan(0.01)
  })
})
