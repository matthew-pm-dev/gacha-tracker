/** A picture's pixels (RGBA, see-through parts ignored) as a PGM file: a short text header, then one gray value each. */
export function toPgm(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array<ArrayBuffer> {
  const gray = new Uint8ClampedArray(width * height)
  for (let i = 0; i < gray.length; i++) gray[i] = Math.round(rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11)
  return grayPgm(gray, width, height)
}

/** The same, for a picture that's already one gray value per point. */
export function grayPgm(gray: Uint8ClampedArray, width: number, height: number): Uint8Array<ArrayBuffer> {
  const head = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`)
  const file = new Uint8Array(head.length + width * height)
  file.set(head)
  file.set(gray, head.length)
  return file
}
