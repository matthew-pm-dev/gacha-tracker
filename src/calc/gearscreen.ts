// Working on pictures of a game's gear panel: cutting out a line of text for reading, removing what drifts by, noticing
// another piece. For every game. Where things are on one game's panel is in games/gear/panels/.
import type { Box } from './recruitscreen'

/** Sizes in a panel's settings are for a game window this high. */
export const FULL_HEIGHT = 1440

export interface Gray {
  data: Uint8ClampedArray
  width: number
  height: number
}

/** How a text looks: white, darker than what's behind it, green, or of any bright color on black. */
export type Ink = 'white' | 'dark' | 'green' | 'bright'

/** One line, enlarged, as black text on white. The text is white and what's behind it is colored, so it goes by the weakest color. `dark`: the text is darker than what's behind it instead. `green`: green text. `bright`: any color, on black. */
export function cutLine(rgba: Uint8ClampedArray, width: number, height: number, box: Box, text: Ink = 'white'): Gray {
  const [tall, pad] = [40, 10]
  const zoom = tall / box.h
  const [w, h] = [Math.round(box.w * zoom), tall]
  const value = (x: number, y: number) => {
    const i = (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4
    if (text === 'green') return rgba[i + 1]
    if (text === 'bright') return Math.max(rgba[i], rgba[i + 1], rgba[i + 2])
    return text === 'dark' ? 255 - Math.max(rgba[i], rgba[i + 1], rgba[i + 2]) : Math.min(rgba[i], rgba[i + 1], rgba[i + 2])
  }
  const light = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [sx, sy] = [box.x + (x + 0.5) / zoom - 0.5, box.y + (y + 0.5) / zoom - 0.5]
      const [x0, y0] = [Math.floor(sx), Math.floor(sy)]
      const [fx, fy] = [sx - x0, sy - y0]
      light[y * w + x] =
        (value(x0, y0) * (1 - fx) + value(x0 + 1, y0) * fx) * (1 - fy) + (value(x0, y0 + 1) * (1 - fx) + value(x0 + 1, y0 + 1) * fx) * fy
    }
  const sorted = light.slice().sort()
  const paper = sorted[sorted.length >> 1]
  const ink = Math.max(sorted[Math.floor(sorted.length * 0.985)], paper + 40)
  const out = { width: w + pad * 2, height: h + pad * 2, data: new Uint8ClampedArray((w + pad * 2) * (h + pad * 2)).fill(255) }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) out.data[(y + pad) * out.width + x + pad] = 255 - ((light[y * w + x] - paper) / (ink - paper) - 0.3) * 1.8 * 255
  return out
}

/** Keeps the darkest of two pictures at every point, in the first one: what drifts by is bright and goes away, the text stays. */
export function keepDarkest(picture: Uint8ClampedArray, other: Uint8ClampedArray) {
  for (let i = 0; i < picture.length; i++) if (other[i] < picture[i]) picture[i] = other[i]
}

/**
 * Whether the text on some lines was replaced. Text only ever gets brighter when something drifts over it, so where it
 * went dark it's gone. That's how another piece is told from a snowflake.
 */
export function textReplaced(before: Uint8ClampedArray, now: Uint8ClampedArray, width: number, height: number, lines: Box[]): boolean {
  const weakest = (p: Uint8ClampedArray, i: number) => Math.min(p[i], p[i + 1], p[i + 2])
  return lines.some((b) => {
    let [text, gone] = [0, 0]
    for (let y = Math.round(b.y); y < Math.min(height, b.y + b.h); y++)
      for (let x = Math.round(b.x); x < Math.min(width, b.x + b.w); x++) {
        const i = (y * width + x) * 4
        const was = weakest(before, i)
        if (was < 165) continue
        text++
        if (weakest(now, i) < was - 45) gone++
      }
    return text > 60 && gone / text > 0.25
  })
}
