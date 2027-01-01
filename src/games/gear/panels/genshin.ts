// Genshin's artifact panel: where things are on it, and how its lines are written. It has no background of its own: the
// text lies on a moving scene with things drifting through it.
import { findSubstat, matchPiece, matchSlot, type Substat } from '../../../calc/gear'
import { readSetName } from '../../../calc/customsets'
import { FULL_HEIGHT, textReplaced } from '../../../calc/gearscreen'
import type { Box } from '../../../calc/recruitscreen'
import type { GearConfig } from '../types'
import type { GearPanel } from './types'

/** The part of the window with the panel, down to the last substat, as parts of its width and height. */
const PANEL = { x: 1940 / 2560, y: 150 / 1440, w: 570 / 2560, h: 625 / 1440 }
/** The line that says who wears the piece. */
const WORN_BY = { x: 2032 / 2560, y: 1229 / 1440, w: 460 / 2560, h: 42 / 1440 }

/** The words on the button that puts the piece on or takes it off. Dark, on a plain button. */
const WEAR_BUTTON = { x: 1985 / 2560, y: 1323 / 1440, w: 195 / 2560, h: 42 / 1440 }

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
const setPart = (starsY: number, scale: number) => ({ ...PANEL, y: PANEL.y + (starsY / scale + SET[0] - LINE) / FULL_HEIGHT, h: (SET[2] - SET[0] + LINE * 2) / FULL_HEIGHT })
/** Its lines, in a picture of that part. */
const setLines = (scale: number): Box[] => SET.map((y) => ({ x: 2 * scale, y: (y - SET[0] + LINE / 2) * scale, w: 560 * scale, h: LINE * scale }))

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

/** One line like "CRIT Rate+7.4%". Null unless it's something the game can show. */
export function readSubstat(cfg: GearConfig, text: string, rarity: number): Substat | null {
  const m = /^(.*?[a-z])\W*\+\s*(\d[\d.,]*)\s*(%?)/i.exec(text.trim())
  if (!m) return null
  const value = Number(m[3] ? m[2].replace(',', '.') : m[2].replace(/[.,]/g, ''))
  if (!Number.isFinite(value) || (m[3] && !/^\d+[.,]\d$/.test(m[2]))) return null
  return findSubstat(cfg, m[1], value, !!m[3], rarity)
}

export const genshinPanel: GearPanel = {
  part: PANEL,
  button: WEAR_BUTTON,
  buttonInk: 'dark',
  find({ data, width, height }, scale) {
    const stars = findStars(data, width, height, scale)
    return stars && { y: stars.y, rarity: stars.count }
  },
  replaced: (before, now, { y, scale }) => textReplaced(before.data, now.data, before.width, before.height, panelLines(y, scale).substats),
  substats: ({ at, cfg, read }, only) => panelLines(at.y, at.scale).substats.map(async (box, i) => (only && !only[i] ? null : readSubstat(cfg, await read(box), at.rarity))),
  slot: async ({ at, cfg, read }) => matchSlot(cfg, await read(panelLines(at.y, at.scale).slot)),
  async level({ at, read }) {
    const m = /^\W*(\d{1,2})$/.exec((await read(panelLines(at.y, at.scale).level)).trim())
    return m && Number(m[1]) <= 20 ? Number(m[1]) : null
  },
  async name({ at, read }, sets) {
    const lines = panelLines(at.y, at.scale).name.filter((b) => b.y + b.h / 2 > 0)
    const text = (await Promise.all(lines.map((b) => read(b)))).join(' ')
    return { piece: matchPiece(sets, text), text }
  },
  main({ at, read }) {
    const { mainName, mainValue } = panelLines(at.y, at.scale)
    return Promise.all([read(mainName), read(mainValue)])
  },
  async setName({ at, readPart }) {
    const lines = await readPart(setPart(at.y, at.scale), 'green', setLines(at.scale))
    return lines && readSetName(lines)
  },
  wornBy: async ({ readPart }) => /Equipped\W+(.*\w)/.exec((await readPart(WORN_BY))?.[0] ?? '')?.[1] ?? '',
  recommended: ({ data, width, height }, { y, scale }) => recommendedLines(data, width, height, y, scale),
}
