import { describe, expect, it } from 'vitest'
import { gearArt } from './art'
import { zzzGear } from './zzz'

// Made by scripts/art/agent-art.py (the colors too): the background and colors go together. The agent in front can be missing: then the page shows their small portrait.
describe("art at the top of ZZZ's agent pages", () => {
  it('has both pictures for everyone the player can choose to be', () => {
    for (const name of Object.values(zzzGear.looks).flatMap((l) => l.names)) {
      for (const kind of ['cards', 'profiles', 'characters'] as const) expect(gearArt('zzz', kind, name), `${kind}: ${name}`).toBeDefined()
    }
  })

  it('has a card and a button color for everyone with a backdrop, and the other way around', async () => {
    const agents = (await zzzGear.characters()).filter((c) => !c.upcoming).map((c) => c.name)
    const looks = Object.values(zzzGear.looks).flatMap((l) => l.names)
    const withBackdrop = Object.keys(zzzGear.backdrops!).filter((n) => !looks.includes(n))
    expect(agents).toEqual(expect.arrayContaining(withBackdrop))
    for (const name of withBackdrop) {
      expect(gearArt('zzz', 'cards', name), name).toBeDefined()
      expect(zzzGear.colors[name], name).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(agents.filter((a) => gearArt('zzz', 'cards', a)).sort()).toEqual([...withBackdrop].sort())
    for (const a of agents.filter((a) => gearArt('zzz', 'profiles', a))) expect(withBackdrop, a).toContain(a)
  })
})
