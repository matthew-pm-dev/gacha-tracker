// Reading a small PNG without a library: enough for the pictures the wiki scales down.
import { inflateSync } from 'node:zlib'

export interface Pixels {
  width: number
  height: number
  /** Red, green, blue and alpha of each pixel, row by row. */
  rgba: Uint8Array
}

/** Only 8-bit pictures with full colors, with or without transparency; throws on others. */
export function readPng(png: Buffer): Pixels {
  const size = png[25] === 6 ? 4 : 3 // bytes per pixel
  if (png.toString('latin1', 1, 4) !== 'PNG' || png[24] !== 8 || ![2, 6].includes(png[25]) || png[28] !== 0) throw new Error('Not a PNG with 8-bit RGB or RGBA')
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  const parts: Buffer[] = []
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)))
  const data = inflateSync(Buffer.concat(parts))
  const rgba = new Uint8Array(width * height * 4)
  const line = width * size
  let above = new Uint8Array(line)
  for (let y = 0; y < height; y++) {
    const start = y * (line + 1)
    const filter = data[start]
    const row = new Uint8Array(data.subarray(start + 1, start + 1 + line))
    // Each byte is saved as the difference to a guess made from its neighbors: left (a), above (b) and above left (c).
    for (let i = 0; i < line; i++) {
      const a = i < size ? 0 : row[i - size]
      const b = above[i]
      const c = i < size ? 0 : above[i - size]
      if (filter === 1) row[i] += a
      else if (filter === 2) row[i] += b
      else if (filter === 3) row[i] += (a + b) >> 1
      else if (filter === 4) {
        const [toA, toB, toC] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]
        row[i] += toA <= toB && toA <= toC ? a : toB <= toC ? b : c
      }
    }
    for (let x = 0; x < width; x++) {
      const to = (y * width + x) * 4
      rgba.set(row.subarray(x * size, x * size + 3), to)
      rgba[to + 3] = size === 4 ? row[x * size + 3] : 255
    }
    above = row
  }
  return { width, height, rgba }
}
