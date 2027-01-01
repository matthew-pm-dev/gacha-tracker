import { describe, expect, it, vi } from 'vitest'
import { matchMain } from '../../../calc/gear'
import { GAMES } from '../..'
import { genshinGear } from '../genshin'
import type { GearConfig } from '../types'
import { zzzGear } from '../zzz'
import { gearPanels } from '.'
import type { PanelLook, Part, Picture } from './types'

// What the reader counts on, for every game's panel.
const settings: Partial<Record<string, GearConfig>> = { genshin: genshinGear, zzz: zzzGear }
const all = Object.entries(gearPanels).map(([id, panel]) => ({ id, cfg: settings[id]!, panel }))

it('there is one for every game with loadouts', () => {
  for (const g of GAMES) if (g.gear) expect(all.find((a) => a.id === g.id)?.cfg, g.id).toBe(g.gear)
})

describe.each(all)('$id', ({ cfg, panel }) => {
  const [width, height] = [Math.round(panel.part.w * 2560), Math.round(panel.part.h * 1440)]
  const filled = (value: number): Picture => ({ data: new Uint8ClampedArray(width * height * 4).fill(value), width, height })
  const at = { y: height / 2, rarity: Number(Object.keys(cfg.maxLevel)[0]), scale: 1 }
  const looking = (text: string) => {
    const read = vi.fn<PanelLook['read']>(async () => text)
    const look: PanelLook = { cfg, at, picture: filled(0), read, readPart: async (_, __, lines) => (lines ?? [0]).map(() => text) }
    return { look, read }
  }

  it('stays inside the window', () => {
    const inside = ({ x, y, w, h }: Part) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1 && y + h <= 1
    expect(inside(panel.part) && inside(panel.button)).toBe(true)
  })

  it('finds nothing in an empty picture', () => {
    for (const value of [0, 128, 255]) expect(panel.find(filled(value), 1)).toBeNull()
  })

  it('takes the same picture for the same piece', () => {
    expect(panel.replaced(filled(200), filled(200), at)).toBe(false)
  })

  it('has an answer for every substat, and only reads the ones asked for', async () => {
    const { look, read } = looking('')
    expect(panel.substats(look)).toHaveLength(cfg.substatCount)
    await Promise.all(panel.substats(look))
    const before = read.mock.calls.length
    const only = Array.from({ length: cfg.substatCount }, (_, i) => i === 1)
    expect(await Promise.all(panel.substats(look, only))).toHaveLength(cfg.substatCount)
    expect(read.mock.calls.length - before).toBe(before / 2 / cfg.substatCount)
    expect(panel.recommended(filled(0), at)).toHaveLength(cfg.substatCount)
  })

  it.each(['', '~ |', 'Nothing like it 12345%'])('makes nothing up out of "%s"', async (text) => {
    const { look } = looking(text)
    expect((await Promise.all(panel.substats(look))).every((s) => s === null)).toBe(true)
    expect(await panel.slot(look)).toBeNull()
    expect(await panel.level(look)).toBeNull()
    expect((await panel.name(look, await cfg.sets())).piece).toBeNull()
    expect(await panel.wornBy(look)).toBeOneOf(['', null])
  })

  it('tells all main stats apart', () => {
    for (const slot of cfg.slots)
      for (const id of slot.mains) {
        const main = cfg.mains.find((m) => m.id === id)!
        for (const [rarity, max] of Object.entries(main.max)) expect(matchMain(cfg, main.label, String(max), slot.id, Number(rarity)), `${slot.id} ${id}`).toBe(id)
      }
  })

  it('has values for every rarity worth saving', () => {
    for (const rarity of Object.keys(cfg.maxLevel).map(Number)) {
      expect(cfg.rarityLabel(rarity)).toBeTruthy()
      expect(cfg.totalRolls[rarity]).toBeDefined()
      for (const s of cfg.substats) expect(s.rolls[rarity]?.length, s.id).toBeGreaterThan(0)
    }
  })
})
