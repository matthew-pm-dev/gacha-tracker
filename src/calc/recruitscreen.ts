// Finds the recruitment tag buttons in a picture of the game. Goes by their look and arrangement, so
// the window's size, shape and title bar don't matter.

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

const DARK = 1
const BLUE = 2 // a picked tag

function buttonColor(r: number, g: number, b: number): number {
  const hi = Math.max(r, g, b)
  if (hi < 75 && hi - Math.min(r, g, b) < 22) return DARK
  if (r < 80 && g > 100 && g < 190 && b > 170 && b - r > 120) return BLUE
  return 0
}

/** Filled areas of one button color with about a button's shape. The text inside doesn't matter. */
function findBoxes(rgba: Uint8ClampedArray, width: number, height: number): Box[] {
  const color = new Uint8Array(width * height)
  for (let i = 0; i < color.length; i++) color[i] = buttonColor(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])
  const boxes: Box[] = []
  const todo: number[] = []
  for (let start = 0; start < color.length; start++) {
    const c = color[start]
    if (!c) continue
    let [left, right, top, bottom, size] = [width, 0, height, 0, 0]
    const visit = (p: number) => {
      color[p] = 0
      todo.push(p)
    }
    visit(start)
    while (todo.length) {
      const p = todo.pop()!
      const x = p % width
      const y = (p - x) / width
      size++
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      if (x > 0 && color[p - 1] === c) visit(p - 1)
      if (x < width - 1 && color[p + 1] === c) visit(p + 1)
      if (y > 0 && color[p - width] === c) visit(p - width)
      if (y < height - 1 && color[p + width] === c) visit(p + width)
    }
    const w = right - left + 1
    const h = bottom - top + 1
    if (w > width * 0.04 && w / h > 2.4 && w / h < 3.8 && size / (w * h) > 0.55) boxes.push({ x: left, y: top, w, h })
  }
  return boxes
}

const near = (a: Box, b: Box) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < b.w * 0.1

/**
 * The five tag buttons: the only equal boxes with three in a row and two right below. Null when this
 * isn't the recruitment screen. `last` is where they were before: if something covers one or two of
 * them and the rest are still there, so are all five.
 */
export function findTagButtons(rgba: Uint8ClampedArray, width: number, height: number, last?: Box[] | null): Box[] | null {
  const boxes = findBoxes(rgba, width, height)
  for (const a of boxes) {
    const at = (column: number, row: number) =>
      boxes.find(
        (b) =>
          Math.abs(b.x - (a.x + column * a.w * 1.15)) < a.w * 0.12 &&
          Math.abs(b.y - (a.y + row * a.h * 1.53)) < a.h * 0.3 &&
          Math.abs(b.w - a.w) < a.w * 0.12 &&
          Math.abs(b.h - a.h) < a.h * 0.25,
      )
    const grid = [a, at(1, 0), at(2, 0), at(0, 1), at(1, 1)]
    if (grid.every((b) => b !== undefined)) return grid
  }
  return last && last.filter((l) => boxes.some((b) => near(b, l))).length >= 3 ? last : null
}

/** Which of the tag buttons are picked: mostly blue rather than dark. */
export function pickedButtons(rgba: Uint8ClampedArray, width: number, boxes: Box[]): boolean[] {
  return boxes.map((b) => {
    let blue = 0
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++) {
        const i = (y * width + x) * 4
        const color = buttonColor(rgba[i], rgba[i + 1], rgba[i + 2])
        blue += color === BLUE ? 1 : color === DARK ? -1 : 0
      }
    return blue > 0
  })
}

/** Where the recruitment time is ("01 : 00 : 00"), between its arrows, going by the tag buttons below it. */
export function timerBox([first]: Box[]): Box {
  return { x: first.x + first.w * 0.35, y: first.y - first.h * 3.6, w: first.w * 2.75, h: first.h * 1.72 }
}

/**
 * Leaves only the digits in a picture of the time, black on white. The game has specks of dust drifting
 * over this screen, and any of them can pass for a dot or part of a digit. Digits are the only dark
 * shapes about as tall as the picture; the colons go too. Returns where they are, left to right.
 */
export function keepDigits(rgba: Uint8ClampedArray, width: number, height: number): Pick<Box, 'x' | 'w'>[] {
  const found: Pick<Box, 'x' | 'w'>[] = []
  const light = new Uint8Array(width * height)
  for (let i = 0; i < light.length; i++) light[i] = Math.max(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])
  const sorted = light.slice().sort()
  const [ink, paper] = [sorted[Math.floor(light.length * 0.02)], sorted[light.length >> 1]]
  const limit = (ink + paper) / 2
  const keep = new Uint8Array(light.length)
  const seen = new Uint8Array(light.length)
  for (let start = 0; start < light.length; start++) {
    if (seen[start] || light[start] >= limit) continue
    const shape = [start]
    seen[start] = 1
    let [left, right, top, bottom] = [width, 0, height, 0]
    for (let n = 0; n < shape.length; n++) {
      const x = shape[n] % width
      const y = (shape[n] - x) / width
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (const [ok, p] of [[x > 0, shape[n] - 1], [x < width - 1, shape[n] + 1], [y > 0, shape[n] - width], [y < height - 1, shape[n] + width]] as const)
        if (ok && !seen[p] && light[p] < limit) {
          seen[p] = 1
          shape.push(p)
        }
    }
    const tall = bottom - top + 1
    if (tall < height * 0.5 || tall > height * 0.85 || right - left + 1 > tall) continue
    found.push({ x: left, w: right - left + 1 })
    // With the soft edge around it, which helps reading.
    for (const p of shape) for (const d of [-width - 1, -width, -width + 1, -1, 0, 1, width - 1, width, width + 1]) if (keep[p + d] !== undefined) keep[p + d] = 1
  }
  for (let i = 0; i < light.length; i++) rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = keep[i] ? ((light[i] - ink) / (paper - ink)) * 255 : 255
  return found.sort((a, b) => a.x - b.x)
}
