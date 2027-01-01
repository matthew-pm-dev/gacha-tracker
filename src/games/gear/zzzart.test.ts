import { describe, expect, it } from 'vitest'
import { gearArt } from './art'
import { zzzGear } from './zzz'

// Made by scripts/art/agent-art.py (the colors too): whoever has one needs the rest too.
describe("art at the top of ZZZ's agent pages", () => {
  it('has both pictures for everyone the player can choose to be', () => {
    for (const name of Object.values(zzzGear.looks).flatMap((l) => l.names)) {
      for (const kind of ['cards', 'profiles', 'characters'] as const) expect(gearArt('zzz', kind, name), `${kind}: ${name}`).toBeDefined()
    }
  })

  it('has both pictures and a button color for everyone with a backdrop, and a backdrop for everyone with a card', async () => {
    const agents = (await zzzGear.characters()).map((c) => c.name)
    const looks = Object.values(zzzGear.looks).flatMap((l) => l.names)
    const withBackdrop = Object.keys(zzzGear.backdrops!).filter((n) => !looks.includes(n))
    expect(agents).toEqual(expect.arrayContaining(withBackdrop))
    for (const name of withBackdrop) {
      expect(gearArt('zzz', 'cards', name), name).toBeDefined()
      expect(gearArt('zzz', 'profiles', name), name).toBeDefined()
      expect(zzzGear.colors[name], name).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(agents.filter((a) => gearArt('zzz', 'cards', a)).sort()).toEqual([...withBackdrop].sort())
  })
})
