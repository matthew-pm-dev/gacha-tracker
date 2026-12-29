// Keeps Genshin's artifact sets, characters and their pictures current, for the Loadouts tab.
// By hand: `node scripts/gear/update.ts`. If the wiki can't be read or something looks off, the lists stay and this fails.
// Pictures are only fetched when they're missing: delete one to get it again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { genshinGear } from '../../src/games/gear/genshin.ts'
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import type { GearCharacter } from '../../src/games/gear/types.ts'
import { charactersOf, linesJson, outBy, setsOf, versionsOf, withBuffs, type WikiPage } from './parse.ts'

const WIKI = 'https://genshin-impact.fandom.com/api.php?format=json&formatversion=2&'
const HEADERS = { 'User-Agent': 'gacha-tracker-import/1.0' }
const LISTS = new URL('../../src/games/gear/', import.meta.url)
const ART = new URL('../../src/assets/gear/genshin/', import.meta.url)

async function wiki<T>(query: Record<string, string>): Promise<T> {
  const r = await fetch(WIKI + new URLSearchParams(query), { headers: HEADERS, signal: AbortSignal.timeout(60_000) })
  if (!r.ok) throw new Error(`${r.status} from the wiki`)
  return (await r.json()) as T
}

const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

async function pagesIn(category: string): Promise<WikiPage[]> {
  const list = await wiki<{ query: { categorymembers: { title: string }[] } }>({ action: 'query', list: 'categorymembers', cmtitle: `Category:${category}`, cmnamespace: '0', cmlimit: '500' })
  const pages: WikiPage[] = []
  for (const titles of chunks(list.query.categorymembers.map((m) => m.title), 40)) {
    const got = await wiki<{ query: { pages: WikiPage[] } }>({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.join('|') })
    pages.push(...got.query.pages)
  }
  return pages
}

/** Saves a list if it changed. It never gets much shorter by itself. */
function save(file: string, what: string, list: object[], least: number) {
  const url = new URL(file, LISTS)
  const before = existsSync(url) ? readFileSync(url, 'utf8').replace(/\r/g, '') : '[]'
  const known = (JSON.parse(before) as unknown[]).length
  if (list.length < Math.max(least, known)) throw new Error(`Only ${list.length} ${what} found, there were ${known}`)
  const text = linesJson(list)
  if (text !== before) writeFileSync(url, text)
  console.log(`${what}: ${list.length}${text === before ? ', nothing new' : ', saved'}`)
}

const sets = setsOf(await pagesIn('Artifact Sets'))
const today = new Date().toISOString().slice(0, 10)
const versions = versionsOf(readFileSync(new URL('../versions.ts', LISTS), 'utf8'), 'genshin')
const knownCharacters = (JSON.parse(readFileSync(new URL('genshin-characters.json', LISTS), 'utf8')) as GearCharacter[]).map((c) => c.name)
const characters = withBuffs(outBy(charactersOf(await pagesIn('Playable Characters')), today, knownCharacters), await pagesIn('Additional Talents'), versions)
save('genshin-sets.json', 'artifact sets', sets, 50)
save('genshin-characters.json', 'characters', characters, 100)

// Small copies, already scaled down by the wiki: twice as wide as they're shown, or nearly.
const SMALL = 48
const wanted: { file: string; title: string; width: number }[] = [
  ...[...characters.map((c) => c.name), ...Object.values(genshinGear.adaptive).flatMap((a) => a.looks)].map((name) => ({ file: `characters/${gearArtKey(name)}`, title: `${name} Icon.png`, width: 160 })),
  ...sets.flatMap((s) => Object.values(s.pieces)).map((name) => ({ file: `pieces/${gearArtKey(name)}`, title: `Item ${name}.png`, width: 128 })),
  ...['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'].map((e) => ({ file: `icons/${gearArtKey(e)}`, title: `Element ${e}.png`, width: SMALL })),
  ...['Flower of Life', 'Plume of Death', 'Sands of Eon', 'Goblet of Eonothem', 'Circlet of Logos'].map((s) => ({ file: `icons/${gearArtKey(s)}`, title: `Icon ${s}.png`, width: 64 })),
  ...['Health', 'Attack', 'Defense', 'Elemental Mastery', 'Energy Recharge', 'Critical Hit', 'Healing', 'Physical', 'Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'].map((s) => ({
    file: `icons/stat-${gearArtKey(s)}`, title: `Icon Attribute ${s}.png`, width: SMALL,
  })),
  ...['Sword', 'Claymore', 'Polearm', 'Bow', 'Catalyst'].map((w) => ({ file: `icons/${gearArtKey(w)}`, title: `Icon ${w}.png`, width: SMALL })),
]
const missing = wanted.filter((w) => !existsSync(new URL(`${w.file}.webp`, ART)))
for (const folder of ['characters', 'pieces', 'icons']) mkdirSync(new URL(folder, ART), { recursive: true })
const urls = new Map<string, string>()
for (const part of chunks(missing, 40)) {
  const got = await wiki<{ query: { pages: { title: string; imageinfo?: { url: string }[] }[] } }>({ action: 'query', prop: 'imageinfo', iiprop: 'url', titles: part.map((w) => `File:${w.title}`).join('|') })
  for (const p of got.query.pages) if (p.imageinfo) urls.set(p.title.slice('File:'.length), p.imageinfo[0].url)
}
let saved = 0
for (const part of chunks(missing, 6))
  await Promise.all(
    part.map(async (w) => {
      const url = urls.get(w.title)
      if (!url) return console.log(`No picture yet: ${w.title}`)
      const small = new URL(url)
      small.pathname += `/scale-to-width-down/${w.width}`
      small.searchParams.set('format', 'webp')
      const r = await fetch(small, { headers: HEADERS, signal: AbortSignal.timeout(60_000) })
      const data = Buffer.from(await r.arrayBuffer())
      if (!r.ok || data.toString('latin1', 8, 12) !== 'WEBP') throw new Error(`${w.title}: ${r.status}, not a picture`)
      writeFileSync(new URL(`${w.file}.webp`, ART), data)
      saved++
    }),
  )
console.log(`pictures: ${saved} new`)
