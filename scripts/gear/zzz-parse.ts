// What only ZZZ's wiki pages and game data have.
import type { GearCharacter, GearSet } from '../../src/games/gear/types.ts'
import { field, firstDay, released, type WikiPage } from './parse.ts'

const textOf = (page: WikiPage) => (page.revisions?.[0].slots.main.content ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/&shy;|\u00ad/g, '')

/** The sets with S discs. The others aren't worth saving. All six discs have the set's name, so the list goes without `pieces`. */
export function setsOf(pages: WikiPage[], versions: [string, string][] = []): Omit<GearSet, 'pieces'>[] {
  const sets = pages.flatMap((page) => {
    const text = textOf(page)
    if (!/\{\{\s*Drive Disc Infobox/i.test(text)) return []
    if (/[[\]{}<>|=]/.test(page.title)) throw new Error(`Odd name: ${page.title}`)
    if (!field(text, 'ranks').split(/\W+/).includes('S')) return []
    // What was in a test version ("0.13") was there from the start.
    const day = firstDay(text, versions) ?? (/\{\{Change History\|\s*0\./.test(text) ? versions[0]?.[1] : undefined)
    return [{ name: page.title, stars: 4, ...(day && { released: day }) }]
  })
  return sets.sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** Attributes of a single agent count as another one, for damage and discs. Lumiflux isn't here: it's one of its own. */
const COUNTS_AS: Record<string, string> = { Frost: 'Ice', 'Auric Ink': 'Ether', 'Honed Edge': 'Physical', 'Genesis Flare': 'Fire' }
/** Names the site shows shorter than the wiki, for good: with the surname, it's hard to see that they're two. */
const SHOWN_AS: Record<string, string> = { 'Orphie Magnusson & Magus': 'Orphie & Magus' }
const RANKS: Record<string, number> = { A: 3, S: 4, I: 5 }

/** Who is in which category, by its name without the ending: "Fire" → everyone in "Fire Attribute Agents". */
export type Groups = Record<string, string[]>

/**
 * The playable agents. Attribute, specialty and rank are only in the page's categories. `elements`, `weapons`: what the
 * site can filter by. Someone with anything else is left out and named in `odd`: it needs adding by hand.
 */
export function agentsOf(pages: WikiPage[], groups: { attributes: Groups; specialties: Groups; ranks: Groups }, elements: string[], weapons: string[]): { agents: GearCharacter[]; odd: string[] } {
  const odd: string[] = []
  const agents = pages.flatMap((page): GearCharacter[] => {
    const text = textOf(page)
    if (!/\{\{\s*Agent Infobox/i.test(text)) return []
    const of = (g: Groups) => Object.keys(g).filter((name) => g[name].includes(page.title))
    const [attributes, [weapon], [rank]] = [of(groups.attributes), of(groups.specialties), of(groups.ranks)]
    // One of their own can be listed along with the one it counts as.
    const own = attributes.find((a) => a in COUNTS_AS) ?? attributes[0]
    const element = COUNTS_AS[own] ?? own
    if (!elements.includes(element) || !weapons.includes(weapon) || !RANKS[rank]) {
      odd.push(`${page.title} (${own ?? 'no attribute'}, ${weapon ?? 'no specialty'}, ${rank ?? 'no rank'})`)
      return []
    }
    const short = field(text, 'brief_name')
    const name = SHOWN_AS[page.title] ?? page.title
    return [{ name, ...(name !== page.title && { full: page.title }), ...(short && short !== name && { short }), element, ...(own !== element && { special: own }), weapon, stars: RANKS[rank], ...released(text) }]
  })
  return { agents: agents.sort((a, b) => a.name.localeCompare(b.name, 'en')), odd }
}

/** An agent in the game's data, the part that's used. */
export interface AgentData {
  name: string
  partner_info?: { full_name?: string }
  fairy_recommend?: { alt_build?: { suit_list: number[] }[] } | null
}

/** Who someone in the game's data is on our list: it has "Jane", with "Jane Doe" in another place, which some don't have. */
export const agentNamed = (agents: GearCharacter[], name: string, full?: string) => agents.find((a) => (a.full ?? a.name) === full) ?? agents.find((a) => a.name === name) ?? agents.find((a) => a.short === name)

/** What the game calls our agents on its agent select, by our name. `names`: everyone in its data. */
export function gameNames(agents: GearCharacter[], names: string[]): Record<string, string> {
  const found: Record<string, string> = {}
  const claim = (fits: (a: GearCharacter, name: string) => boolean) => {
    // The longest first: "Starlight - Billy" before "Billy", who is in both.
    for (const name of [...names].sort((a, b) => b.length - a.length)) {
      if (Object.values(found).includes(name)) continue
      const who = agents.filter((a) => !found[a.name] && fits(a, name))
      if (who.length === 1) found[who[0].name] = name
    }
  }
  claim((a, name) => a.name === name || a.full === name)
  claim((a, name) => a.short === name)
  claim((a, name) => ` ${a.name} `.includes(` ${name} `))
  return found
}

/**
 * The agents with the short name to show: the game's, otherwise the one we already have, otherwise the wiki's (in `agents`).
 * So when the site with the game's data is gone one day, nobody's name changes, and new agents still get one. When the
 * game uses the whole name but the wiki has a shorter one (Pan Yinhu), the whole one is saved as `short`, to keep it that way.
 */
export const withGameNames = (agents: GearCharacter[], before: GearCharacter[], game: Record<string, string>): GearCharacter[] =>
  agents.map(({ name, full, short: wiki, ...rest }) => {
    const short = game[name] ?? before.find((b) => b.name === name)?.short ?? wiki
    return { name, ...(full && { full }), ...(short && (short !== name || wiki) && { short }), ...rest }
  })

/**
 * The sets the game lists first for an agent: those of the first build in its data. `slot4` and `slot2` beside it look like
 * the answer but aren't: they have newer sets than the game shows (Ellen: Dawn's Bloom, where it shows Polar Metal).
 * None if a set isn't known.
 */
export function recommendedOf(data: AgentData, setNames: Record<string, string>, known: string[]): string[] {
  const sets = (data.fairy_recommend?.alt_build?.[0]?.suit_list ?? []).map((id) => setNames[String(id)])
  return sets.every((s) => known.includes(s)) ? sets : []
}
