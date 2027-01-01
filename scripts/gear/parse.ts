// Reading the wiki, for every game. What only one game's pages have is in its own file (genshin-parse.ts).
import type { GearCharacter, GearSet } from '../../src/games/gear/types.ts'
import type { Pixels } from './png.ts'

export interface WikiPage {
  title: string
  revisions?: { slots: { main: { content: string } } }[]
}

/** The first day of the version a page says something was added in. */
export const firstDay = (text: string, versions: [string, string][]) => {
  const version = /\{\{Change History\|\s*([^}|]*?)\s*[}|]/.exec(text)?.[1]
  return versions.find(([v]) => v === version)?.[1]
}

/** The newest day any of these pages was added to the game, by who it's for: the page's field `who`. */
export function newestBy(pages: WikiPage[], who: string, versions: [string, string][]): Map<string, string> {
  const days = new Map<string, string>()
  for (const page of pages) {
    const text = page.revisions?.[0].slots.main.content ?? ''
    const day = firstDay(text, versions)
    const name = field(text, who)
    if (day && name && day > (days.get(name) ?? '')) days.set(name, day)
  }
  return days
}

/** Adds when characters were improved, if that was after they came out. `days`: by the wiki's name for them. */
export const improved = (list: GearCharacter[], days: Map<string, string>): GearCharacter[] =>
  list.map((c) => {
    const buffed = days.get(c.full ?? c.name)
    return buffed && c.released && buffed > c.released ? { ...c, buffed } : c
  })

/**
 * The names of known sets that aren't in a new list. The game never renames or removes a set, so it's a mistake on the way
 * or a corrected name, and saved artifacts have the old one: without it they'd be of an unknown set.
 */
export const goneNames = (before: Pick<GearSet, 'name'>[], after: Pick<GearSet, 'name'>[]) => before.map((s) => s.name).filter((name) => !after.some((s) => s.name === name))

/** Whether a picture is cut off flat at its top edge: at least `least` solid pixels in the first row, from column `from` on. */
export function cutAtTop({ width, rgba }: Pixels, from: number, least: number): boolean {
  let solid = 0
  for (let x = Math.max(0, from); x < width; x++) if (rgba[x * 4 + 3] > 60) solid++
  return solid >= least
}

/** One field of an infobox, without notes. */
export const field = (text: string, name: string) => new RegExp(`^\\|\\s*${name}\\s*=(.*)$`, 'm').exec(text)?.[1].replace(/<ref.*$/, '').trim() ?? ''

/** A game's versions and their first days, out of the text of versions.ts. */
export function versionsOf(file: string, game: string): [string, string][] {
  const list = new RegExp(`^  ${game}: \\[$([\\s\\S]*?)^  \\],$`, 'm').exec(file.replace(/\r/g, ''))?.[1]
  if (!list) throw new Error(`No ${game} list in versions.ts`)
  return [...list.matchAll(/\['([^']+)', '([\d-]+)'\]/g)].map((m) => [m[1], m[2]])
}

export const released = (text: string) => {
  const day = /^\d{4}-\d\d-\d\d/.exec(field(text, 'releaseDate'))?.[0]
  return day ? { released: day } : {}
}

/**
 * Without characters who aren't out: the wiki's editors mark who is playable by hand, which can be early or a mistake.
 * New ones need a release date that has come. `known`: names already in the list, which stay.
 */
export const outBy = (list: GearCharacter[], today: string, known: string[]) => list.filter((c) => known.includes(c.name) || (!!c.released && c.released <= today))

/** One entry per line, so changes are easy to see. */
export const linesJson = (list: object[]) => `[\n${list.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n]\n`
