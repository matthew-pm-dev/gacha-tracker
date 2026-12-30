// Finds the lines of text on Genshin's artifact panel, and cuts them out for reading. The panel has no background of
// its own: the text lies on a moving scene with things drifting through it.
import type { Box } from './recruitscreen'

/** Sizes below are for a game window this high. */
export const FULL_HEIGHT = 1440

/** The part of the window with the panel, down to the last substat, as parts of its width and height. */
export const PANEL = { x: 1940 / 2560, y: 150 / 1440, w: 570 / 2560, h: 625 / 1440 }
/** The line that says who wears the piece. */
export const WORN_BY = { x: 2032 / 2560, y: 1229 / 1440, w: 460 / 2560, h: 42 / 1440 }

/** The words on the button that puts the piece on or takes it off. Dark, on a plain button. */
export const WEAR_BUTTON = { x: 1985 / 2560, y: 1323 / 1440, w: 195 / 2560, h: 42 / 1440 }

const STAR = { left: 12, size: 36, step: 45 }
/** Where the stars can be: under a name of one to four lines. */
const STARS_FROM = 195
const STARS_TO = 400
/** The set's name, under the substats: green, on up to three lines. */
const SET = [298, 338, 377]
/** Middles of the lines, going from the stars: a long name moves everything down. */
const LEVEL = 56
const SUBSTATS = [111, 156, 202, 247]
const MAIN = -66
const SLOT = -125
const NAME = [-297, -243, -189]
const LINE = 42

const isGold = (r: number, g: number, b: number) => r > 215 && g > 150 && g < 225 && b < 110

/** The row of stars: its middle, and how many. Null when this isn't the panel. `scale`: size compared with FULL_HEIGHT. */
export function findStars(rgba: Uint8ClampedArray, width: number, height: number, scale: number): { y: number; count: number } | null {
  const [left, right] = [Math.round((STAR.left - 4) * scale), Math.round((STAR.left + STAR.step * 5) * scale)]
  const gold = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return isGold(rgba[i], rgba[i + 1], rgba[i + 2])
  }
  let best = { top: 0, bottom: 0, size: 0 }
  let run = { top: -1, bottom: 0, size: 0 }
  for (let y = Math.round(STARS_FROM * scale); y < Math.min(height, STARS_TO * scale); y++) {
    let n = 0
    for (let x = left; x < right; x++) if (gold(x, y)) n++
    if (n >= 6 * scale) {
      if (run.top < 0) run = { top: y, bottom: y, size: 0 }
      run.bottom = y
      run.size += n
      if (run.size > best.size) best = run
    } else run = { top: -1, bottom: 0, size: 0 }
  }
  const tall = best.bottom - best.top + 1
  if (tall < STAR.size * 0.6 * scale || tall > STAR.size * 1.4 * scale) return null
  /** How much of the space between two places is gold. */
  const golden = (from: number, to: number) => {
    let [n, all] = [0, 0]
    for (let y = best.top; y <= best.bottom; y++)
      for (let x = Math.round(from * scale); x < to * scale; x++) {
        all++
        if (gold(x, y)) n++
      }
    return n / all
  }
  let count = 0
  for (let s = 0; s < 5; s++) {
    const from = STAR.left + s * STAR.step
    // Separate stars, not just something of that color.
    if (golden(from + STAR.size + 2, from + STAR.step - 1) > 0.15) return null
    if (golden(from, from + STAR.size) < 0.2) break
    count++
  }
  return count ? { y: (best.top + best.bottom) / 2, count } : null
}

/** The part of the window with the set's name, for stars at `starsY` in the panel. It can be below the panel's picture. */
export const setPart = (starsY: number, scale: number) => ({ ...PANEL, y: PANEL.y + (starsY / scale + SET[0] - LINE) / FULL_HEIGHT, h: (SET[2] - SET[0] + LINE * 2) / FULL_HEIGHT })
/** Its lines, in a picture of that part. */
export const setLines = (scale: number): Box[] => SET.map((y) => ({ x: 2 * scale, y: (y - SET[0] + LINE / 2) * scale, w: 560 * scale, h: LINE * scale }))

/** Where each line is, in the picture of the panel. */
export function panelLines(starsY: number, scale: number) {
  const line = (middle: number, x: number, w: number, h = LINE): Box => ({ x: x * scale, y: starsY + (middle - h / 2) * scale, w: w * scale, h: h * scale })
  return {
    level: line(LEVEL, 14, 74, 34),
    substats: SUBSTATS.map((y) => line(y, 38, 515)),
    mainName: line(MAIN, 20, 330, 50),
    mainValue: line(MAIN, 380, 165, 50),
    slot: line(SLOT, 10, 400),
    name: NAME.map((y) => line(y, 8, 550, 54)),
  }
}

/**
 * Which substats the game recommends for the character on screen: it puts a lighter bar behind those. Compared just
 * left of the text with the gaps above and below, because the scene behind it has any color. Null when it isn't clear.
 */
export function recommendedLines(rgba: Uint8ClampedArray, width: number, height: number, starsY: number, scale: number): (boolean | null)[] {
  const light = (middle: number) => {
    const all: number[] = []
    for (let y = Math.round((middle - 3) * scale + starsY); y <= (middle + 3) * scale + starsY; y++)
      for (let x = Math.round(17 * scale); x < 25 * scale; x++) {
        const i = (Math.min(height - 1, y) * width + x) * 4
        all.push(rgba[i] + rgba[i + 1] + rgba[i + 2])
      }
    return all.sort((a, b) => a - b)[all.length >> 1] / 3
  }
  return SUBSTATS.map((middle) => {
    // Not through the middle of the line: there's a dot in front of the text.
    const more = light(middle - 10) - (light(middle - 23) + light(middle + 23)) / 2
    return more > 20 ? true : more < 10 ? false : null
  })
}

export interface Gray {
  data: Uint8ClampedArray
  width: number
  height: number
}

/** One line, enlarged, as black text on white. The text is white and what's behind it is colored, so it goes by the weakest color. `dark`: the text is darker than what's behind it instead. `green`: green text. */
export function cutLine(rgba: Uint8ClampedArray, width: number, height: number, box: Box, text: 'white' | 'dark' | 'green' = 'white'): Gray {
  const [tall, pad] = [40, 10]
  const zoom = tall / box.h
  const [w, h] = [Math.round(box.w * zoom), tall]
  const value = (x: number, y: number) => {
    const i = (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4
    if (text === 'green') return rgba[i + 1]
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
