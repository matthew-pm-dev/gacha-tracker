// What only Genshin's wiki pages have.
import type { GearCharacter, GearSet } from '../../src/games/gear/types.ts'
import { field, firstDay, released, type WikiPage } from './parse.ts'

const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet']

const ELEMENTS = ['Pyro', 'Hydro', 'Electro', 'Cryo', 'Anemo', 'Geo', 'Dendro']
const WEAPONS = ['Sword', 'Claymore', 'Polearm', 'Bow', 'Catalyst']

/** The sets, with their pieces' names by slot, from the box on each set's page. Some sets only have a circlet. `versions`: for when they came out. */
export function setsOf(pages: WikiPage[], versions: [string, string][] = []): GearSet[] {
  const sets = pages.flatMap((page) => {
    const text = page.revisions?.[0].slots.main.content ?? ''
    if (!/\{\{\s*Artifact Set Infobox/i.test(text)) return []
    const pieces: Record<string, string> = {}
    for (const slot of SLOTS) {
      const name = new RegExp(`^\\|\\s*${slot}\\s*=(.*)$`, 'm').exec(text)?.[1].replace(/&shy;|\u00ad/g, '').replace(/<!--.*?-->/g, '').trim()
      if (!name) continue
      if (/[[\]{}<>|=]/.test(name)) throw new Error(`Odd name on ${page.title}: ${name}`)
      pieces[slot] = name
    }
    if (!Object.keys(pieces).length) throw new Error(`No pieces found on ${page.title}`)
    // Where its pieces come from is listed by rarity: "source5.1", "source4.1".
    const stars = Math.max(0, ...[...text.matchAll(/^\|\s*source(\d)[.\d]*[ \t]*=[ \t]*\S/gm)].map((m) => Number(m[1])))
    const day = firstDay(text, versions)
    return [{ name: page.title, pieces, ...(stars && { stars }), ...(day && { released: day }) }]
  })
  return sets.sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** Each character's namecard, by its wiki title ("Mualani: Sharky"). `byHand`: for those it can't find by name. */
export function cardTitles(names: string[], titles: string[], byHand: Record<string, string>): Map<string, string> {
  const byOwner = new Map(titles.map((t) => [t.split(':')[0], t]))
  return new Map(names.flatMap((name) => {
    const title = byHand[name] ?? byOwner.get(name)
    return title ? [[name, title] as const] : []
  }))
}

/**
 * Adds when characters were improved. The game does that with an extra talent for older ones (Hexerei, Stellar-Conduct),
 * and the wiki files those under "Additional Talents", with their version. New characters come with one too: that's no buff.
 */
export function withBuffs(list: GearCharacter[], talents: WikiPage[], versions: [string, string][]): GearCharacter[] {
  const buffs = new Map<string, string>()
  for (const page of talents) {
    const text = page.revisions?.[0].slots.main.content ?? ''
    const start = firstDay(text, versions)
    const name = field(text, 'character')
    if (start && name && start > (buffs.get(name) ?? '')) buffs.set(name, start)
  }
  return list.map((c) => {
    const buffed = buffs.get(c.name)
    return buffed && c.released && buffed > c.released ? { ...c, buffed } : c
  })
}

/** The playable characters. The Traveler is one, whatever their element: they keep their artifacts. */
export function charactersOf(pages: WikiPage[]): GearCharacter[] {
  const list = pages.flatMap((page): GearCharacter[] => {
    // Without comments first: some are at the start of a line, before a field.
    const text = (page.revisions?.[0].slots.main.content ?? '').replace(/<!--[\s\S]*?-->/g, '')
    if (page.title === 'Traveler') return [{ name: page.title, stars: 5, weapon: 'Sword', ...released(text) }]
    if (!/\{\{\s*Character Infobox/i.test(text) || /^(Aether|Lumine|Traveler .*)$/.test(page.title)) return []
    const [element, weapon, stars] = [field(text, 'element'), field(text, 'weapon'), Number(field(text, 'quality'))]
    // Characters without an element of their own (from the Miliastra Wonderland) don't use artifacts like the others.
    if (!ELEMENTS.includes(element)) return []
    if (!WEAPONS.includes(weapon) || (stars !== 4 && stars !== 5)) throw new Error(`Odd weapon or rarity on ${page.title}: ${weapon}, ${stars}`)
    return [{ name: page.title, element, weapon, stars, ...released(text) }]
  })
  return list.sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** What the wiki already knows about an announced character: weapon and rarity, when they're filled in. */
export function announcedDetails(page: WikiPage | undefined): Pick<GearCharacter, 'weapon' | 'stars'> {
  const text = (page?.revisions?.[0].slots.main.content ?? '').replace(/<!--[\s\S]*?-->/g, '')
  const [weapon, stars] = [field(text, 'weapon'), Number(field(text, 'quality'))]
  return { ...(WEAPONS.includes(weapon) && { weapon }), ...((stars === 4 || stars === 5) && { stars }) }
}
