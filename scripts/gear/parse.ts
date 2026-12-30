import { inflateSync } from 'node:zlib'
import type { GearCharacter, GearSet } from '../../src/games/gear/types.ts'

export interface WikiPage {
  title: string
  revisions?: { slots: { main: { content: string } } }[]
}

const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet']

/** The first day of the version a page says something was added in. */
const firstDay = (text: string, versions: [string, string][]) => {
  const version = /\{\{Change History\|\s*([^}|]*?)\s*[}|]/.exec(text)?.[1]
  return versions.find(([v]) => v === version)?.[1]
}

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

/**
 * The names of known sets that aren't in a new list. The game never renames or removes a set, so it's a mistake on the way
 * or a corrected name, and saved artifacts have the old one: without it they'd be of an unknown set.
 */
export const goneNames = (before: Pick<GearSet, 'name'>[], after: Pick<GearSet, 'name'>[]) => before.map((s) => s.name).filter((name) => !after.some((s) => s.name === name))

/** Each character's namecard, by its wiki title ("Mualani: Sharky"). `byHand`: for those it can't find by name. */
export function cardTitles(names: string[], titles: string[], byHand: Record<string, string>): Map<string, string> {
  const byOwner = new Map(titles.map((t) => [t.split(':')[0], t]))
  return new Map(names.flatMap((name) => {
    const title = byHand[name] ?? byOwner.get(name)
    return title ? [[name, title] as const] : []
  }))
}

/** Whether a picture is cut off flat at its top edge: at least `least` solid pixels in the first row, from column `from` on.
    Reads only the first row, so there's no row above it to undo the PNG's filters with. */
export function cutAtTop(png: Buffer, from: number, least: number): boolean {
  if (png.toString('latin1', 1, 4) !== 'PNG' || png[24] !== 8 || png[25] !== 6 || png[28] !== 0) throw new Error('Not a PNG with 8-bit RGBA')
  const width = png.readUInt32BE(16)
  const data: Buffer[] = []
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) if (png.toString('latin1', at + 4, at + 8) === 'IDAT') data.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)))
  const [filter, ...row] = inflateSync(Buffer.concat(data)).subarray(0, 1 + width * 4)
  // 1 and 4 add the pixel to the left, 3 adds half of it, 0 and 2 nothing.
  for (let i = 4; i < row.length; i++) row[i] = (row[i] + (filter === 1 || filter === 4 ? row[i - 4] : filter === 3 ? row[i - 4] >> 1 : 0)) & 255
  let solid = 0
  for (let x = Math.max(0, from); x < width; x++) if (row[x * 4 + 3] > 60) solid++
  return solid >= least
}

/** One field of an infobox, without notes. */
const field = (text: string, name: string) => new RegExp(`^\\|\\s*${name}\\s*=(.*)$`, 'm').exec(text)?.[1].replace(/<ref.*$/, '').trim() ?? ''

const ELEMENTS = ['Pyro', 'Hydro', 'Electro', 'Cryo', 'Anemo', 'Geo', 'Dendro']
const WEAPONS = ['Sword', 'Claymore', 'Polearm', 'Bow', 'Catalyst']

/** A game's versions and their first days, out of the text of versions.ts. */
export function versionsOf(file: string, game: string): [string, string][] {
  const list = new RegExp(`^  ${game}: \\[$([\\s\\S]*?)^  \\],$`, 'm').exec(file.replace(/\r/g, ''))?.[1]
  if (!list) throw new Error(`No ${game} list in versions.ts`)
  return [...list.matchAll(/\['([^']+)', '([\d-]+)'\]/g)].map((m) => [m[1], m[2]])
}

const released = (text: string) => {
  const day = /^\d{4}-\d\d-\d\d/.exec(field(text, 'releaseDate'))?.[0]
  return day ? { released: day } : {}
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

/**
 * Without characters who aren't out: the wiki's editors mark who is playable by hand, which can be early or a mistake.
 * New ones need a release date that has come. `known`: names already in the list, which stay.
 */
export const outBy = (list: GearCharacter[], today: string, known: string[]) => list.filter((c) => known.includes(c.name) || (!!c.released && c.released <= today))

/** What the wiki already knows about an announced character: weapon and rarity, when they're filled in. */
export function announcedDetails(page: WikiPage | undefined): Pick<GearCharacter, 'weapon' | 'stars'> {
  const text = (page?.revisions?.[0].slots.main.content ?? '').replace(/<!--[\s\S]*?-->/g, '')
  const [weapon, stars] = [field(text, 'weapon'), Number(field(text, 'quality'))]
  return { ...(WEAPONS.includes(weapon) && { weapon }), ...((stars === 4 || stars === 5) && { stars }) }
}

/** One entry per line, so changes are easy to see. */
export const linesJson = (list: object[]) => `[\n${list.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n]\n`
