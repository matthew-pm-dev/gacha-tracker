// What only ZZZ's wiki pages and game data have.
import type { GearCharacter, GearSet } from '../../src/games/gear/types.ts'
import type { Announcement } from './announced.ts'
import type { Post } from './hoyolab.ts'
import { field, firstDay, improved, newestBy, released, type WikiPage } from './parse.ts'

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

interface Kinds {
  attributes: Groups
  specialties: Groups
  ranks: Groups
}

/** An agent's attribute (and their own version of it), specialty and rank, by the categories their page is in. */
function kindsOf(title: string, { attributes, specialties, ranks }: Kinds) {
  const of = (g: Groups) => Object.keys(g).filter((name) => g[name].includes(title))
  const [mine, [weapon], [rank]] = [of(attributes), of(specialties), of(ranks)]
  // One of their own can be listed along with the one it counts as.
  const own = mine.find((a) => a in COUNTS_AS) ?? mine[0]
  return { own, element: COUNTS_AS[own] ?? own, weapon, rank }
}

/**
 * The playable agents. Attribute, specialty and rank are only in the page's categories. `elements`, `weapons`: what the
 * site can filter by. Someone with anything else is left out and named in `odd`: it needs adding by hand.
 */
export function agentsOf(pages: WikiPage[], groups: Kinds, elements: string[], weapons: string[]): { agents: GearCharacter[]; odd: string[] } {
  const odd: string[] = []
  const agents = pages.flatMap((page): GearCharacter[] => {
    const text = textOf(page)
    if (!/\{\{\s*Agent Infobox/i.test(text)) return []
    const { own, element, weapon, rank } = kindsOf(page.title, groups)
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

/**
 * Adds when agents were improved ("Potential Vision"). Each gets new versions of several skills, and with them one new skill
 * that "awakens": that's the day. Single skills aren't exact: Ellen got the first ones in 2.0, as a trial, and one
 * of Koleda's has the wrong version on the wiki. Who has no such skill goes by the newest of the others.
 */
export function withPotential(agents: GearCharacter[], skills: WikiPage[], versions: [string, string][]): GearCharacter[] {
  const awakening = skills.filter((s) => /^(Awakened Potential|Potential Awakening)\b/.test(s.title))
  return improved(agents, new Map([...newestBy(skills, 'agent', versions), ...newestBy(awakening, 'agent', versions)]))
}

/** Who the official posts announce: "Agent Record | Cecilia". Each comes twice, and only the one without a video has the picture. */
export function agentRecords(posts: Post[]): Announcement[] {
  return posts.flatMap(({ subject, day, images }) => {
    const name = /\bAgent Record\s*[|｜丨]\s*([^|｜丨<>{}[\]]{1,40}?)\s*$/.exec(subject)?.[1]
    return name && images.length ? [{ name, day, art: images[0] }] : []
  })
}

/**
 * Someone announced, with what the wiki has on them: their whole name (the post only has "Cecilia"), and what HoYoverse's picture shows
 * as icons, attribute and specialty. Without a page (yet), only what's known. `name`: what they go by now.
 */
export function announcedAgent(name: string, page: WikiPage | undefined, groups: Kinds, elements: string[], weapons: string[]): GearCharacter {
  const text = page ? textOf(page) : ''
  if (!page || !/\{\{\s*Agent Infobox/i.test(text)) return { name }
  const shown = SHOWN_AS[page.title] ?? page.title
  const short = field(text, 'brief_name')
  const { own, element, weapon, rank } = kindsOf(page.title, groups)
  return {
    name: shown,
    ...(shown !== page.title && { full: page.title }),
    ...(short && short !== shown && { short }),
    ...(elements.includes(element) && { element, ...(own !== element && { special: own }) }),
    ...(weapons.includes(weapon) && { weapon }),
    ...(RANKS[rank] && { stars: RANKS[rank] }),
  }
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
