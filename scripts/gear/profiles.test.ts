import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import { genshinGear } from '../../src/games/gear/genshin.ts'
import characters from '../../src/games/gear/genshin-characters.json' with { type: 'json' }

/** The height of a WebP picture with transparency, out of its header. */
const heightOf = (file: URL) => {
  const data = readFileSync(file)
  expect(data.toString('latin1', 12, 16)).toBe('VP8X')
  return data.readUIntLE(27, 3) + 1
}

it("has every profile picture as high as the page expects, or the face isn't in its place", () => {
  const wrong = characters.flatMap(({ name }) => {
    const file = new URL(`../../src/assets/gear/genshin/profiles/${gearArtKey(name)}.webp`, import.meta.url)
    if (!existsSync(file)) return []
    const high = heightOf(file)
    return high === 572 + (genshinGear.tops?.[name] ?? 0) ? [] : [`${name}: ${high}`]
  })
  expect(wrong).toEqual([])
})

it('only has names of characters in the lists of what sticks out', () => {
  const names = new Set(characters.map((c) => c.name))
  const listed = [...genshinGear.cutOff, ...Object.keys(genshinGear.tops ?? {}), ...Object.keys(genshinGear.sticksOut ?? {})]
  expect(listed.filter((n) => !names.has(n))).toEqual([])
})
