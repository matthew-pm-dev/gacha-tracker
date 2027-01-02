// The color of an artifact set's art, for a single piece of it in a build of another set.
import { hexOf, toOklch } from './color.ts'
import type { Pixels } from './png.ts'

/** Nothing usable in the art: a pale gray-blue. Also in the stylesheet, for sets the player added. */
export const PLAIN = '#aebfde'
const LIGHTNESS = 0.75
const NEAR = 22
/** The hues that look like a 5★'s gold. */
const GOLD = [38.5, 108]
const isGold = (h: number) => h >= GOLD[0] && h <= GOLD[1]
/** What says "5★" in the app: the card's background (ours and the game's) and the stars. */
const FIVE_STAR = ['#d79a4b', '#e1a953', '#ffd24a']
const TOO_CLOSE = 0.05

const at = (c: number, h: number) => [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]
const fiveStar = FIVE_STAR.map((hex) => {
  const { c, h } = toOklch(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]))
  return at(c, h)
})

/** Really close to a 5★ color: less colorful until it isn't. */
export function tonedDown(c: number, h: number): string {
  const close = (colorful: number) => {
    const [x, y] = at(colorful, h)
    return fiveStar.some(([a, b]) => Math.hypot(x - a, y - b) < TOO_CLOSE)
  }
  let colorful = c
  while (colorful > 0.03 && close(colorful)) colorful -= 0.002
  return hexOf(LIGHTNESS, colorful, h)
}

/** `share`: how much of the art has about this hue, `c`: how colorful it is there. */
interface Peak { h: number; share: number; c: number }

/** The three hues most of the art has. */
function peaksOf(pictures: Pixels[]): Peak[] {
  const weights = new Array<number>(360).fill(0)
  const seen: { c: number; h: number }[] = []
  let total = 0
  for (const { rgba } of pictures)
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 3] <= 128) continue
      total++
      const { l, c, h } = toOklch(rgba[i], rgba[i + 1], rgba[i + 2])
      if (c <= 0.05 || l <= 0.22 || l >= 0.95) continue
      seen.push({ c, h })
      weights[Math.floor(h) % 360] += c
    }
  const peaks: Peak[] = []
  for (let n = 0; n < 3; n++) {
    // Hues further away count less, so the peak is in the middle of its hues.
    const sums = weights.map((_, h) => Array.from({ length: 2 * NEAR + 1 }, (_, i) => weights[(h + i - NEAR + 360) % 360] * (NEAR + 1 - Math.abs(i - NEAR))).reduce((a, b) => a + b, 0))
    const most = Math.max(...sums)
    if (most <= 0) break
    const top = sums.indexOf(most)
    const off = (h: number) => ((h - top + 540) % 360) - 180
    const near = seen.filter((p) => Math.abs(off(p.h)) <= NEAR)
    const colors = near.reduce((a, p) => a + p.c, 0) || 1
    peaks.push({ h: (top + near.reduce((a, p) => a + off(p.h) * p.c, 0) / colors + 360) % 360, share: near.length / total, c: near.reduce((a, p) => a + p.c * p.c, 0) / colors })
    for (let i = -NEAR - 8; i <= NEAR + 8; i++) weights[(top + i + 360) % 360] = 0
  }
  return peaks
}

/** From the pictures of all its pieces: a color that isn't gold and can be seen in the art, or else the strongest one. */
export function setColor(pictures: Pixels[]): string {
  const peaks = peaksOf(pictures)
  const strongest = (list: Peak[]) => list.reduce((a, b) => (b.share * b.c > a.share * a.c ? b : a))
  const colorful = (c: number, least: number) => Math.min(0.15, Math.max(least, c * 1.15))
  const clear = peaks.filter((p) => !isGold(p.h) && p.share >= 0.035 && p.c >= 0.06)
  if (clear.length) {
    const { h, c } = strongest(clear)
    // Between red and gold looks like the 5★ color, so those go towards red.
    return tonedDown(colorful(c, 0.09), h > 27 && h <= GOLD[0] ? 27 : h)
  }
  if (!peaks.length) return PLAIN
  const { h, c } = peaks.find((p) => !isGold(p.h) && p.share >= 0.01 && p.c >= 0.055) ?? strongest(peaks)
  return tonedDown(colorful(c, isGold(h) ? 0.06 : 0.09), h)
}
