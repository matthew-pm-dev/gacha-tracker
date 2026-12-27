/** A picture's pixels (RGBA, see-through parts ignored) as a PGM file: a short text header, then one gray value each. */
export function toPgm(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array<ArrayBuffer> {
  const head = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`)
  const file = new Uint8Array(head.length + width * height)
  file.set(head)
  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]
    file[head.length + i] = Math.round(r * 0.3 + g * 0.59 + b * 0.11)
  }
  return file
}
