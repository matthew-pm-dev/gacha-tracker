// The color of the buttons on a character's page, picked from their namecard.
import type { Pixels } from './png.ts'

// OKLCH: lightness, colorfulness and hue the way eyes see them, so colors with the same lightness look equally bright.
// Formulas: https://bottosson.github.io/posts/oklab/
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const fromLinear = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

export function toOklch(r: number, g: number, b: number): { l: number; c: number; h: number } {
  const [lr, lg, lb] = [r, g, b].map((v) => toLinear(v / 255))
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, bb), h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 }
}

/** As #rrggbb. Colors a screen can't show get less colorful, not another hue. */
export function hexOf(l: number, c: number, h: number): string {
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const rgb = [4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3, -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3, -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3]
  if (c > 0.001 && rgb.some((v) => v < -0.0005 || v > 1.0005)) return hexOf(l, c - 0.002, h)
  return '#' + rgb.map((v) => Math.round(fromLinear(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')
}

/** The same lightness for everyone, so dark text is as easy to read on every button. */
const LIGHTNESS = 0.82
const NEAR = 25

/** The hue most of a picture has, colorful parts counting more. Gray pictures give a nearly gray color. */
export function buttonColor({ rgba }: Pixels): string {
  const weights = new Array<number>(360).fill(0)
  const seen: { c: number; h: number }[] = []
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue
    const { c, h } = toOklch(rgba[i], rgba[i + 1], rgba[i + 2])
    seen.push({ c, h })
    weights[Math.floor(h) % 360] += c
  }
  // Hues further away count less, so the peak is in the middle of its hues, not at their edge.
  const around = (h: number) => Array.from({ length: 2 * NEAR + 1 }, (_, i) => weights[(h + i - NEAR + 360) % 360] * (NEAR + 1 - Math.abs(i - NEAR))).reduce((a, b) => a + b, 0)
  const sums = weights.map((_, h) => around(h))
  const peak = sums.indexOf(Math.max(...sums))
  const off = (h: number) => ((h - peak + 540) % 360) - 180
  const near = seen.filter((p) => Math.abs(off(p.h)) <= NEAR)
  const total = near.reduce((a, p) => a + p.c, 0)
  if (!total) return hexOf(LIGHTNESS, 0, 0)
  const hue = (peak + near.reduce((a, p) => a + off(p.h) * p.c, 0) / total + 360) % 360
  // As colorful as those parts, within limits: neither neon nor lifeless, unless the card is gray itself.
  const colorful = near.reduce((a, p) => a + p.c * p.c, 0) / total
  return hexOf(LIGHTNESS, colorful < 0.025 ? colorful : Math.min(0.125, Math.max(0.06, colorful * 1.15)), hue)
}
