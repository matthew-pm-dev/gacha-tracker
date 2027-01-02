import { describe, expect, it } from 'vitest'
import doc from '../../docs/FAN-CONTENT.md?raw'
import { GAMES } from '.'

// What each publisher asks for: docs/FAN-CONTENT.md.
describe('copyright notices', () => {
  it.each(GAMES)('$name has one, from official rules written down in the docs', (g) => {
    expect(g.notice.text).toContain('©')
    expect(g.notice.rules).toMatch(/^https:\/\//)
    expect(doc).toContain(g.notice.rules)
  })

  it("names the game where the publisher's wording does", () => {
    for (const id of ['hsr', 'zzz', 'hi3', 'arknights', 'endfield']) {
      const g = GAMES.find((x) => x.id === id)!
      expect(g.notice.text).toContain(`erived from ${g.name}`)
    }
  })
})
