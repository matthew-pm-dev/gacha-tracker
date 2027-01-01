// Zenless Zone Zero's disc panel: where things are on it, and how its lines are written. Every stat has its own black
// bar, with the name on the left and the value on the right. Another disc fades in: the bars turn black last.
import { findSubstat, matchSet, type Substat } from '../../../calc/gear'
import { FULL_HEIGHT, textReplaced } from '../../../calc/gearscreen'
import type { Box } from '../../../calc/recruitscreen'
import type { GearConfig } from '../types'
import type { GearPanel, PanelLook, Picture } from './types'

/** The part of the window with the panel, from the name down to the bar with the set's name, as parts of its width and height. */
const PANEL = { x: 816 / 2560, y: 155 / FULL_HEIGHT, w: 490 / 2560, h: 810 / FULL_HEIGHT }
/** The word on the button, slanted. White on black, except while it's pressed. */
const WEAR_BUTTON = { x: 1880 / 2560, y: 1343 / FULL_HEIGHT, w: 192 / 2560, h: 58 / FULL_HEIGHT }

/** The level's bar comes first. Its middle, under a name of one to three lines. */
const LEVEL_FROM = 95
const LEVEL_TO = 210
const BAR = 59
/** Middles of the lines, going from the level's: a long name moves everything down. */
const TITLE = -70
const MAIN = 127
const SUBSTATS = [254, 324, 393, 462]
const SET = 585
const LINE = 42
/** Where there's never text in a bar: between the longest name and the longest value. The level's bar is shorter. */
const EMPTY = { from: 357, to: 377 }
const EMPTY_LEVEL = { from: 296, to: 330 }
/** Bars that every disc has, also one that isn't leveled: three substats for an S disc, at least one for the others. */
const SURE = [MAIN, ...SUBSTATS.slice(0, 3)]
const SURE_BELOW_S = SURE.slice(0, 2)
const BLACK = 7
const SHINING = 120
/** Text that's done fading in. */
const FULL = 238

const brightest = ({ data, width }: Picture, x: number, y: number) => {
  const i = (y * width + x) * 4
  return Math.max(data[i], data[i + 1], data[i + 2])
}

/** The color of the round letter on the left of the level: gold for S, pink for A, blue for B. Its rim shines white. */
function rankAt({ data, width }: Picture, y: number, scale: number): 'S' | 'below' | null {
  const count = (from: number, to: number, is: (r: number, g: number, b: number) => boolean) => {
    let n = 0
    for (let row = Math.round(y + from * scale); row <= Math.round(y + to * scale); row++)
      for (let x = Math.round(18 * scale); x < Math.round(50 * scale); x++) {
        const i = (row * width + x) * 4
        if (is(data[i], data[i + 1], data[i + 2])) n++
      }
    return n
  }
  if (count(-15, -15, (r, g, b) => r > 190 && g > 110 && b < 110) > 5 * scale) return 'S'
  const colored = count(-15, 15, (r, g, b) => b > 130 && (Math.min(r, b) - g > 50 || b - r > 80))
  return colored > 150 * scale * scale ? 'below' : null
}

/** The middle of the level's bar. Null when this isn't the panel, or while it's still fading in. `scale`: size compared with FULL_HEIGHT. */
export function findBars(picture: Picture, scale: number): number | null {
  const black = (y: number, { from, to } = EMPTY) => {
    const [left, right] = [Math.round(from * scale), Math.round(to * scale)]
    let n = 0
    for (let x = left; x < right; x++) if (brightest(picture, x, y) <= BLACK) n++
    return n >= (right - left) * 0.9
  }
  const isBar = (middle: number) => {
    let n = 0
    const [from, to] = [Math.round(middle - 22 * scale), Math.round(middle + 22 * scale)]
    for (let y = from; y <= to; y++) if (y < picture.height && black(y)) n++
    return n >= (to - from + 1) * 0.95
  }
  // Behind a question of the game that's fading away, the bars are black already.
  const shines = (b: Box) => {
    let n = 0
    for (let y = Math.round(b.y); y < b.y + b.h; y++) for (let x = Math.round(b.x); x < b.x + b.w; x++) if (brightest(picture, x, y) >= FULL) n++
    return n > 20 * scale * scale
  }
  let top = -1
  for (let y = Math.round((LEVEL_FROM - BAR / 2 - 4) * scale); y < Math.min(picture.height, (LEVEL_TO + BAR / 2 + 4) * scale); y++) {
    if (black(y, EMPTY_LEVEL)) {
      if (top < 0) top = y
      continue
    }
    const [tall, middle] = [y - top, (top + y - 1) / 2]
    // Everything black isn't a row of bars.
    if (top >= 0 && Math.abs(tall - BAR * scale) <= 5 * scale + 1 && (rankAt(picture, middle, scale) === 'below' ? SURE_BELOW_S : SURE).every((m) => isBar(middle + m * scale)) && !isBar(middle + (MAIN / 2) * scale))
      return shines(discLines(middle, scale).mainValue) ? middle : null
    top = -1
  }
  return null
}

/** Where each line is, in the picture of the panel. */
export function discLines(levelY: number, scale: number) {
  const line = (middle: number, x: number, w: number, h = LINE): Box => ({ x: x * scale, y: levelY + (middle - h / 2) * scale, w: w * scale, h: h * scale })
  return {
    title: line(TITLE, 0, 485, 44),
    level: line(0, 90, 220),
    mainName: line(MAIN, 18, 360),
    mainValue: line(MAIN, 375, 96),
    substats: SUBSTATS.map((y) => ({
      name: line(y, 18, 352),
      // "Anomaly Proficiency +3" doesn't fit: smaller, with the number on a second line.
      small: line(y - 12, 18, 340, 30),
      more: line(y + 15, 18, 60, 28),
      value: line(y, 375, 96),
    })),
    set: line(SET, 18, 450),
  }
}

/**
 * A line cut off where its text ends, or null when there's none. What only touches its top doesn't count: that's the
 * tail of a "g" or "y" in the line above, and "[2]" on a line of its own was read as "[21" with it. `bright`: part of the text.
 */
function trimmed(picture: Picture, box: Box, scale: number, bright: (x: number, y: number) => boolean): Box | null {
  let [first, last] = [Infinity, -1]
  for (let x = Math.max(0, Math.round(box.x)); x < Math.min(picture.width, box.x + box.w); x++) {
    let n = 0
    for (let y = Math.max(0, Math.round(box.y + box.h * 0.3)); y < Math.min(picture.height, box.y + box.h); y++) if (bright(x, y)) n++
    if (n < 2) continue
    first = Math.min(first, x)
    last = x
  }
  const room = 6 * scale
  return last < 0 ? null : { ...box, x: first - room, w: last - first + 1 + 2 * room }
}

/** Whether a substat's name takes two lines: only then there's text this high up in its bar. */
function twoLines(picture: Picture, name: Box, scale: number): boolean {
  let n = 0
  const middle = name.y + name.h / 2
  for (let y = Math.round(middle - 21 * scale); y <= middle - 15 * scale; y++)
    for (let x = Math.round(name.x); x < name.x + 300 * scale; x++) if (brightest(picture, x, y) > SHINING) n++
  return n > 30 * scale * scale
}

/** The value as written: "4.8%", "36", "2,200". */
function readValue(text: string): { value: number; percent: boolean } | null {
  const m = /^\W*(\d[\d.,]*)\s*(%?)\W*$/.exec(text.trim())
  if (!m) return null
  const value = Number(m[2] ? m[1].replace(',', '.') : m[1].replace(/[.,]/g, ''))
  return Number.isFinite(value) ? { value, percent: !!m[2] } : null
}

/**
 * One bar, like "CRIT Rate +1" and "4.8%". Null unless it's something the game can show. Every roll gives the same, so
 * the number behind the name has to agree with the value.
 */
export function readDiscSubstat(cfg: GearConfig, name: string, value: string, rarity: number): Substat | null {
  const shown = readValue(value)
  const m = /^(.*?[a-z])[^a-z\d]*(\d)?\W*$/i.exec(name.trim()) // the "+" can be read as another sign
  const found = shown && m && findSubstat(cfg, m[1], shown.value, shown.percent, rarity)
  if (!found) return null
  const [roll] = cfg.substats.find((s) => s.id === found.id)!.rolls[rarity]
  return Math.round(found.value / roll) === 1 + Number(m[2] ?? 0) ? found : null
}

/** "Freedom Blues [1]": the number at the end. */
export const readDiscSlot = (title: string) => /[[({|]\s*([1-6])\s*[\])}|]?\W*$/.exec(title.trim())?.[1] ?? null

/** The slot, from the end of the name. Its last line can be just "[2]". */
async function readSlot({ at, picture, read }: PanelLook): Promise<string | null> {
  const { title } = discLines(at.y, at.scale)
  const white = (x: number, y: number) => {
    const i = (y * picture.width + x) * 4
    return Math.min(picture.data[i], picture.data[i + 1], picture.data[i + 2]) > 200
  }
  const text = trimmed(picture, title, at.scale, white)
  return (text && readDiscSlot(await read(text))) ?? readDiscSlot(await read(title))
}

export const zzzPanel: GearPanel = {
  part: PANEL,
  button: WEAR_BUTTON,
  buttonInk: 'white',
  find(picture, scale) {
    const y = findBars(picture, scale)
    if (y === null) return null
    return { y, rarity: rankAt(picture, y, scale) === 'S' ? 4 : 3 }
  },
  replaced(before, now, { y, scale }) {
    const { title, level, mainValue, substats } = discLines(y, scale)
    return textReplaced(before.data, now.data, before.width, before.height, [title, level, mainValue, ...substats.map((s) => s.value)])
  },
  substats: ({ at, cfg, picture, read }, only) =>
    discLines(at.y, at.scale).substats.map(async (line, i) => {
      if (only && !only[i]) return null
      const names = twoLines(picture, line.name, at.scale) ? [line.small, line.more] : [line.name]
      const boxes = [line.value, ...names]
      const readAll = async (all: Box[]) => {
        const [value, ...name] = await Promise.all(all.map((b) => read(b, 'bright')))
        return readDiscSubstat(cfg, name.join(' '), value, at.rarity)
      }
      // The picture holds still, so a second try has to be a different one: cut off where the text ends, and smaller.
      // Now and then a short word like "PEN" isn't seen at all.
      const other = (b: Box) => {
        const t = trimmed(picture, b, at.scale, (x, y) => brightest(picture, x, y) > SHINING) ?? b
        return names.length > 1 ? t : { ...t, y: t.y - 7 * at.scale, h: t.h + 14 * at.scale }
      }
      return (await readAll(boxes)) ?? readAll(boxes.map(other))
    }),
  slot: readSlot,
  async level({ at, read }) {
    const m = /(\d{1,2})\s*\/\s*(?:9|1[25])\D*$/.exec(await read(discLines(at.y, at.scale).level, 'bright'))
    return m && Number(m[1]) <= 15 ? Number(m[1]) : null
  },
  async name(look, sets) {
    const lines = discLines(look.at.y, look.at.scale)
    const [text, slot] = await Promise.all([look.read(lines.set, 'bright'), readSlot(look)])
    const set = matchSet(sets, text)
    return { piece: set && slot ? { set: set.name, slot, name: set.name } : null, text: set ? '' : text }
  },
  main({ at, read }) {
    const { mainName, mainValue } = discLines(at.y, at.scale)
    return Promise.all([read(mainName, 'bright'), read(mainValue, 'bright')])
  },
  setName: async ({ at, read }) => (await read(discLines(at.y, at.scale).set, 'bright')) || null,
  // Only a small portrait, without a name.
  wornBy: async () => null,
  /** The names of recommended ones are orange. The number behind a name always is, so only its first letters count. */
  recommended: ({ data, width }, { y, scale }) =>
    SUBSTATS.map((middle) => {
      let [white, orange] = [0, 0]
      for (let r = Math.round(y + (middle - 20) * scale); r <= y + (middle + 12) * scale; r++)
        for (let x = Math.round(24 * scale); x < 62 * scale; x++) {
          const i = (r * width + x) * 4
          if (data[i] < 200) continue
          if (data[i + 2] > 170) white++
          else if (data[i + 2] < 100) orange++
        }
      const all = white + orange
      return all < 40 * scale * scale ? null : orange > all * 0.8 ? true : white > all * 0.8 ? false : null
    }),
}
