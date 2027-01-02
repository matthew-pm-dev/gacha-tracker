import { gearArtKey } from './artkey.ts'
import type { GearConfig } from './types.ts'

/** How wide each measured part of a picture is, in pixels on the page (STEP in scripts/art/outlines.py). */
const STEP = 10
/** The link back: how far it reaches from the left, and how high above the box art may come without getting in its way. Its letters start at 20, and a tip or two behind their lower half doesn't hurt. */
const LINK = { wide: 110, above: 25 }

/**
 * Whether someone's art sticks out so far that the link back has to start beside it. Otherwise it stays at the left, where
 * people look for it. `name`: whose picture is shown. Without measurements it makes room, since covering it is worse.
 */
export function linkMakesRoom({ outlines, cutOff, sticksOut }: Pick<GearConfig, 'outlines' | 'cutOff' | 'sticksOut'>, name: string): boolean {
  if (cutOff.includes(name)) return false
  const heights = outlines?.[gearArtKey(name)]
  if (!heights) return true
  const { from = 0, until = Infinity, high = Infinity } = sticksOut?.[name] ?? {}
  return heights.some((h, i) => i * STEP < Math.min(LINK.wide, until) && (i + 1) * STEP > from && Math.min(h, high) > LINK.above)
}
