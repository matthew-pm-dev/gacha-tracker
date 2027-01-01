// ZZZ's Drive Disc sets, agents and their pictures, from its wiki, and the sets the game recommends for each agent.
import { readFileSync, writeFileSync } from 'node:fs'
import { withShortNames } from '../../src/calc/setnames.ts'
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import type { GearCharacter, GearSet } from '../../src/games/gear/types.ts'
import { zzzGear } from '../../src/games/gear/zzz.ts'
import { nextAnnounced, type Rhythm } from './announced.ts'
import { artFolder, chunks, HEADERS, LISTS, openWiki, save, savePictures, type Findings, type WantedPicture, type Wiki } from './frame.ts'
import { announcements, knownAnnounced, saveAnnounced, saveUpcomingArt } from './hoyolab.ts'
import { goneNames, outBy, versionsOf, type WikiPage } from './parse.ts'
import { agentNamed, agentRecords, agentsOf, announcedAgent, gameNames, recommendedOf, setsOf, withGameNames, withPotential, type AgentData, type Groups } from './zzz-parse.ts'

const wiki = openWiki('https://zenless-zone-zero.fandom.com/api.php')
const ART = artFolder('zzz')
const RECOMMENDED = new URL('zzz-recommended.json', LISTS)

const ZZZ_OFFICIAL = '219270333'
/** From 2.1 to 3.4, announcements came 12 days before a patch to 9 days after, for the patch after it. Kafka came out 30 days into hers. */
const RHYTHM: Rhythm = { early: 14, secondHalf: 30 }

/** The members of several categories, by the part of the name before `ending`. */
async function groupsOf(w: Wiki, categories: string[], ending: string): Promise<Groups> {
  const names = categories.filter((c) => c.endsWith(ending))
  return Object.fromEntries(await Promise.all(names.map(async (c) => [c.slice(0, -ending.length), await w.titlesIn(c)] as const)))
}

/** From a site with the game's data: a fan site that can be gone one day, so nothing may depend on it. */
async function ask<T>(path: string): Promise<T> {
  const r = await fetch(`https://static.nanoka.cc/${path}`, { headers: HEADERS, signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`${r.status} for ${path}`)
  return (await r.json()) as T
}

/** That site has versions that aren't out too: only the live one is used. */
async function liveVersion(): Promise<string> {
  const version = (await ask<{ zzz: { live: string } }>('manifest.json')).zzz.live
  if (!/^[\w.+-]+$/.test(version)) throw new Error(`Odd version: ${version}`)
  return version
}

/** Everyone's name on the game's agent select. None if the site can't be read. */
async function namesInGame(agents: GearCharacter[]): Promise<Record<string, string>> {
  try {
    const list = await ask<Record<string, { en?: unknown }>>(`zzz/${await liveVersion()}/character.json`)
    const found = gameNames(agents, Object.values(list).flatMap(({ en }) => (typeof en === 'string' && /^[^<>{}]{1,40}$/.test(en) ? [en] : [])))
    const without = agents.filter((a) => !found[a.name]).map((a) => a.name)
    console.log(`names in the game: ${Object.keys(found).length} agents${without.length ? `, not for ${without.join(', ')}` : ''}`)
    return found
  } catch (e) {
    console.log(`The game's names can't be read, so agents keep theirs and new ones get the wiki's: ${String(e)}`)
    return {}
  }
}

interface Recommended {
  version: string
  agents: Record<string, string[]>
}

/**
 * The sets the game recommends: without a filter, it lists these first. Not on the wiki, so
 * it's from a site with the game's data. That has versions that aren't out too: only the live one is used, and only for
 * agents already on our list. Everyone is read again when a new version is live, otherwise only who is missing.
 */
async function recommended(before: Recommended, agents: GearCharacter[], sets: string[]): Promise<Recommended> {
  const version = await liveVersion()
  const old = before.version === version ? before.agents : {}
  if (agents.every((a) => old[a.name])) return before
  const [list, equipment] = await Promise.all([ask<Record<string, { en: string }>>(`zzz/${version}/character.json`), ask<Record<string, { en: { name: string } }>>(`zzz/${version}/equipment.json`)])
  const setNames = Object.fromEntries(Object.entries(equipment).map(([id, s]) => [id, s.en.name]))
  // Who isn't in the new data keeps what they had.
  const found: Record<string, string[]> = { ...before.agents }
  const wanted = Object.entries(list).filter(([id, { en }]) => /^\d+$/.test(id) && !old[agentNamed(agents, en)?.name ?? ''])
  for (const part of chunks(wanted, 6))
    await Promise.all(
      part.map(async ([id]) => {
        const data = await ask<AgentData>(`zzz/${version}/en/character/${id}.json`)
        const who = agentNamed(agents, data.name, data.partner_info?.full_name)
        const got = recommendedOf(data, setNames, sets)
        if (who && got.length) found[who.name] = got
      }),
    )
  return { version, agents: found }
}

const recommendedJson = ({ version, agents }: Recommended) =>
  `{\n  "version": ${JSON.stringify(version)},\n  "agents": {\n${Object.entries(agents)
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .map(([name, sets]) => `    ${JSON.stringify(name)}: ${JSON.stringify(sets)}`)
    .join(',\n')}\n  }\n}\n`

export async function updateZzz(): Promise<Findings> {
  const today = new Date().toISOString().slice(0, 10)
  const versions = versionsOf(readFileSync(new URL('../versions.ts', LISTS), 'utf8'), 'zzz')
  const problems: string[] = []

  const knownSets = JSON.parse(readFileSync(new URL('zzz-sets.json', LISTS), 'utf8')) as Omit<GearSet, 'pieces'>[]
  const readSets = setsOf(await wiki.pagesIn('Drive Discs'), versions)
  const gone = goneNames(knownSets, readSets)
  if (gone.length) {
    const added = goneNames(readSets, knownSets)
    problems.push(`These Drive Disc sets aren't on the wiki under their name anymore: ${gone.join(', ')}. ${added.length ? `New there: ${added.join(', ')}. ` : ''}The list of sets stays as it was. If a name was corrected, discs saved under the old one have to be moved along when the list changes.`)
  }
  const withPieces = (list: Omit<GearSet, 'pieces'>[]): GearSet[] => list.map((s) => ({ ...s, pieces: Object.fromEntries(zzzGear.slots.map(({ id }) => [id, s.name])) }))
  const { sets, added: named } = withShortNames(withPieces(gone.length ? knownSets : readSets), withPieces(knownSets))

  const [attributeNames, specialtyNames, agentPages, ranks] = await Promise.all([
    wiki.categoriesIn('Agents by Attribute'),
    wiki.categoriesIn('Agents by Specialty'),
    wiki.pagesIn('Playable Agents'),
    groupsOf(wiki, ['A-Rank Agents', 'S-Rank Agents', 'I-Rank Agents'], '-Rank Agents'),
  ])
  const [attributes, specialties] = await Promise.all([groupsOf(wiki, attributeNames, ' Attribute Agents'), groupsOf(wiki, specialtyNames, ' Specialty Agents')])
  const before = JSON.parse(readFileSync(new URL('zzz-characters.json', LISTS), 'utf8')) as GearCharacter[]
  const groups = { attributes, specialties, ranks }
  const read = agentsOf(agentPages, groups, zzzGear.elements, zzzGear.weapons)
  if (read.odd.length) problems.push(`These agents have something the site doesn't know yet, so they aren't on the list: ${read.odd.join(', ')}. A new attribute goes in \`scripts/gear/zzz-parse.ts\` (if it counts as another one) or in \`src/games/gear/zzz.ts\`.`)
  const out = outBy(read.agents, today, before.map((c) => c.name))
  const agents = withPotential(withGameNames(out, before, await namesInGame(out)), await wiki.pagesIn('Potential Vision Skills'), versions)
  save('zzz-sets.json', 'disc sets', sets.map(({ name, stars, released, short }) => ({ name, stars, released, short })), 32)
  save('zzz-characters.json', 'agents', agents, 65)

  try {
    const before = JSON.parse(readFileSync(RECOMMENDED, 'utf8')) as Recommended
    const now = await recommended(before, agents, sets.map((s) => s.name))
    writeFileSync(RECOMMENDED, recommendedJson(now))
    console.log(`recommended sets: ${Object.keys(now.agents).length} agents, version ${now.version}`)
    const week = new Date(Date.parse(today) - 7 * 86_400_000).toISOString().slice(0, 10)
    const without = agents.filter((a) => !now.agents[a.name] && (a.released ?? '') < week).map((a) => a.name)
    if (without.length) problems.push(`The sets the game recommends aren't known for: ${without.join(', ')}. Until they are, the site advises a filter for them. They can be added by hand in \`src/games/gear/zzz-recommended.json\`.`)
  } catch (e) {
    // Only saves a click in the game, so nothing waits for it.
    console.log(`Recommended sets stay as they were: ${String(e)}`)
  }

  // Twice as wide as they're shown, or nearly. Special attributes have an icon of their own.
  const SMALL = 48
  const icon = (name: string, file = name) => ({ file: `icons/${gearArtKey(file)}`, title: `Icon ${name}.png`, width: SMALL })
  const specials = [...new Set(agents.flatMap((a) => a.special ?? []))]
  const wanted: WantedPicture[] = [
    ...agents.map(({ name, full = name }) => ({ file: `characters/${gearArtKey(name)}`, title: `Agent ${full} Icon.png`, width: 160 })),
    // Only to choose between them: as an agent, they look the same.
    ...Object.values(zzzGear.looks).flatMap((l) => l.names).map((name) => ({ file: `characters/${gearArtKey(name)}`, title: `Agent ${name} Icon.png`, width: 160 })),
    ...agents.map(({ name, full = name }) => ({ file: `sides/${gearArtKey(name)}`, title: `Agent ${full} Circle Icon.png`, width: 80 })),
    ...sets.map(({ name }) => ({ file: `pieces/${gearArtKey(name)}`, title: `Drive Disc ${name} Icon.png`, width: 128 })),
    ...[...zzzGear.elements, ...specials, ...zzzGear.weapons].map((n) => icon(n)),
    ...['HP', 'ATK', 'DEF', 'CRIT Rate', 'CRIT DMG', 'Anomaly Proficiency', 'Anomaly Mastery', 'PEN', 'PEN Ratio', 'Impact', 'Energy Regen'].map((s) => icon(`Stat ${s}`, `stat-${s}`)),
  ]
  await savePictures(wiki, ART, zzzGear, wanted)

  // The next patch's agents. Rules in announced.ts.
  /** Goes by the wiki's page, looked up every day: posts have a part of the name, and the page may come later. */
  const lookUp = async <T extends { name: string; full?: string }>(c: T) => {
    const got = await wiki.ask<{ query: { pages: WikiPage[] } }>({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: c.full ?? c.name })
    return { ...c, ...announcedAgent(c.name, got.query.pages[0], groups, zzzGear.elements, zzzGear.weapons) }
  }
  const [version, start] = versions.filter(([, day]) => day <= today).at(-1)!
  const patch = { version, start }
  const waiting = await Promise.all(knownAnnounced('zzz').map(lookUp))
  const posts = await announcements({ uid: ZZZ_OFFICIAL, before: waiting, patch, rhythm: RHYTHM, today, problems, read: async (all) => Promise.all(agentRecords(all).map(lookUp)) })
  // Both names are the wiki's, so they're the same or not: "Billy Kid" is a part of "Starlight - Billy Kid".
  const next = nextAnnounced({ before: waiting, posts, released: agents, patch, today, rhythm: RHYTHM, same: (a, b) => a === b })
  problems.push(...next.problems)
  const announced = await Promise.all(next.list.map(lookUp))
  saveAnnounced('zzz', announced)
  // The posters are 1440 wide, with the agent at the bottom. The face was in this square for 28 of the 30 from 2.1 to 3.5.
  const portraits = await saveUpcomingArt(ART, announced, { x: 370, up: 1900, side: 800, width: 200 })
  return { problems, newSets: named, portraits }
}
