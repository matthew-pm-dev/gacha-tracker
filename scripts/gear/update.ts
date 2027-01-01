// Keeps Genshin's artifact sets, characters and their pictures current, for the Loadouts tab.
// By hand: `node scripts/gear/update.ts`. If the wiki can't be read or something looks off, the lists stay and this fails.
// Pictures are only fetched when they're missing: delete one to get it again.
// Also the next patch's characters (announced.ts). If the announcements can't be read, or a known set's name is gone from
// the wiki, that list stays and the rest still goes on: problems go in tmp/gear-problems.md, which gear.yml turns into a GitHub issue.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { genshinGear } from '../../src/games/gear/genshin.ts'
import { withShortNames } from '../../src/calc/setnames.ts'
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import type { AnnouncedCharacter, GearCharacter, GearSet } from '../../src/games/gear/types.ts'
import { ANNOUNCED_BY, introduced, nextAnnounced, type Announcement } from './announced.ts'
import { announcedDetails, cardTitles, charactersOf, cutAtTop, goneNames, linesJson, outBy, setsOf, versionsOf, withBuffs, type WikiPage } from './parse.ts'
import { buttonColor } from './color.ts'
import { readPng } from './png.ts'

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

async function titlesIn(category: string): Promise<string[]> {
  const list = await wiki<{ query: { categorymembers: { title: string }[] } }>({ action: 'query', list: 'categorymembers', cmtitle: `Category:${category}`, cmnamespace: '0', cmlimit: '500' })
  return list.query.categorymembers.map((m) => m.title)
}

async function pagesIn(category: string): Promise<WikiPage[]> {
  const pages: WikiPage[] = []
  for (const titles of chunks(await titlesIn(category), 40)) {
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

const today = new Date().toISOString().slice(0, 10)
const versions = versionsOf(readFileSync(new URL('../versions.ts', LISTS), 'utf8'), 'genshin')
const problems: string[] = []
const knownSets = JSON.parse(readFileSync(new URL('genshin-sets.json', LISTS), 'utf8')) as GearSet[]
const readSets = setsOf(await pagesIn('Artifact Sets'), versions)
const gone = goneNames(knownSets, readSets)
if (gone.length) {
  const added = goneNames(readSets, knownSets)
  problems.push(`These artifact sets aren't on the wiki under their name anymore: ${gone.join(', ')}. ${added.length ? `New there: ${added.join(', ')}. ` : ''}The list of sets stays as it was. If a name was corrected, artifacts saved under the old one have to be moved along when the list changes.`)
}
// Their short names, for naming builds. New ones are guessed and go in tmp/gear-new-sets.md, for a GitHub issue of their own.
const { sets, added: named } = withShortNames(gone.length ? knownSets : readSets, knownSets)
const knownCharacters = (JSON.parse(readFileSync(new URL('genshin-characters.json', LISTS), 'utf8')) as GearCharacter[]).map((c) => c.name)
const characters = withBuffs(outBy(charactersOf(await pagesIn('Playable Characters')), today, knownCharacters), await pagesIn('Additional Talents'), versions)
save('genshin-sets.json', 'artifact sets', sets, 50)
save('genshin-characters.json', 'characters', characters, 100)

// The namecards for friendship 10, behind the top of a character's page. Two go by another name there. The Traveler has no
// friendship, so theirs is the achievement card with two stars, for the twins.
const CARDS_BY_HAND = { Tartaglia: 'Childe: Foul Legacy', 'Arataki Itto': 'Itto: Oni Face', Traveler: 'Achievement: Orbits' }
const cards = cardTitles(characters.map((c) => c.name), await titlesIn('Character Namecards'), CARDS_BY_HAND)
for (const c of characters) if (!cards.has(c.name)) console.log(`No namecard yet: ${c.name}`)

// Small copies, already scaled down by the wiki: twice as wide as they're shown, or nearly.
const SMALL = 48
const PROFILE = 446
const SIDE = 80
const wanted: { file: string; title: string; width?: number; profileOf?: string }[] = [
  ...[...characters.map((c) => c.name), ...Object.values(genshinGear.adaptive).flatMap((a) => a.looks)].map((name) => ({ file: `characters/${gearArtKey(name)}`, title: `${name} Icon.png`, width: 160 })),
  // The game's own small portraits for who wears something, in the corner of an artifact.
  ...[...characters.map((c) => c.name), ...Object.values(genshinGear.adaptive).flatMap((a) => a.looks)].map((name) => ({ file: `sides/${gearArtKey(name)}`, title: `${name} Side Icon.png`, width: SIDE })),
  ...[...cards].map(([name, title]) => ({ file: `cards/${gearArtKey(name)}`, title: `Namecard Background ${title.replace(':', '')}.png`, width: 840 })),
  // The Traveler has none there: theirs were made by hand (docs/LOADOUTS.md). By height: how wide they are differs.
  ...characters.filter((c) => !(c.name in genshinGear.adaptive)).map(({ name }) => ({ file: `profiles/${gearArtKey(name)}`, title: `${name} Profile.png`, profileOf: name })),
  ...sets.flatMap((s) => Object.values(s.pieces)).map((name) => ({ file: `pieces/${gearArtKey(name)}`, title: `Item ${name}.png`, width: 128 })),
  ...['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'].map((e) => ({ file: `icons/${gearArtKey(e)}`, title: `Element ${e}.png`, width: SMALL })),
  ...['Flower of Life', 'Plume of Death', 'Sands of Eon', 'Goblet of Eonothem', 'Circlet of Logos'].map((s) => ({ file: `icons/${gearArtKey(s)}`, title: `Icon ${s}.png`, width: 64 })),
  ...['Health', 'Attack', 'Defense', 'Elemental Mastery', 'Energy Recharge', 'Critical Hit', 'Healing', 'Physical', 'Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'].map((s) => ({
    file: `icons/stat-${gearArtKey(s)}`, title: `Icon Attribute ${s}.png`, width: SMALL,
  })),
  ...['Sword', 'Claymore', 'Polearm', 'Bow', 'Catalyst'].map((w) => ({ file: `icons/${gearArtKey(w)}`, title: `Icon ${w}.png`, width: SMALL })),
]
const missing = wanted.filter((w) => !existsSync(new URL(`${w.file}.webp`, ART)))
for (const folder of ['characters', 'sides', 'cards', 'profiles', 'pieces', 'icons']) mkdirSync(new URL(folder, ART), { recursive: true })
const urls = new Map<string, string>()
for (const part of chunks(missing, 40)) {
  const got = await wiki<{ query: { pages: { title: string; imageinfo?: { url: string }[] }[] } }>({ action: 'query', prop: 'imageinfo', iiprop: 'url', titles: part.map((w) => `File:${w.title}`).join('|') })
  for (const p of got.query.pages) if (p.imageinfo) urls.set(p.title.slice('File:'.length), p.imageinfo[0].url)
}
let saved = 0
const cutOff = new Set(genshinGear.cutOff)
for (const part of chunks(missing, 6))
  await Promise.all(
    part.map(async (w) => {
      const url = urls.get(w.title)
      if (!url) return console.log(`No picture yet: ${w.title}`)
      const copy = async (format: 'webp' | 'png') => {
        const small = new URL(url)
        small.pathname += w.width ? `/scale-to-width-down/${w.width}` : `/scale-to-height-down/${PROFILE}`
        small.searchParams.set('format', format)
        const r = await fetch(small, { headers: HEADERS, signal: AbortSignal.timeout(60_000) })
        if (!r.ok) throw new Error(`${w.title}: ${r.status}`)
        return Buffer.from(await r.arrayBuffer())
      }
      const data = await copy('webp')
      if (data.toString('latin1', 8, 12) !== 'WEBP') throw new Error(`${w.title}: not a picture`)
      if (w.profileOf) {
        // Only what's in sight counts: the box starts 435px left of the face. As a PNG, since Node can't read WebP.
        const { usual, others } = genshinGear.faces
        const scale = PROFILE / 1320
        const [x] = others[w.profileOf] ?? usual
        const png = await copy('png')
        let cut = true // also when it can't be read: then it stays inside the box, which is never wrong
        try {
          cut = cutAtTop(readPng(png), Math.round((x - 435) * scale), Math.round(18 * scale))
        } catch (e) {
          console.log(`${w.title}: ${String(e)}`)
        }
        if (cut) cutOff.add(w.profileOf)
        else cutOff.delete(w.profileOf)
      }
      writeFileSync(new URL(`${w.file}.webp`, ART), data)
      saved++
    }),
  )
console.log(`pictures: ${saved} new`)

// The color of the buttons on each character's page, to go with their namecard. Picked once: hand changes are kept.
const colors: Record<string, string> = { ...genshinGear.colors }
const colorless = [...cards].filter(([name]) => !colors[name]).map(([name, title]) => ({ name, file: `File:Namecard Background ${title.replace(':', '')}.png` }))
for (const part of chunks(colorless, 6)) {
  const got = await wiki<{ query: { pages: { title: string; imageinfo?: { url: string }[] }[] } }>({ action: 'query', prop: 'imageinfo', iiprop: 'url', titles: part.map((c) => c.file).join('|') })
  await Promise.all(
    part.map(async ({ name, file }) => {
      const url = got.query.pages.find((p) => p.title === file)?.imageinfo?.[0].url
      if (!url) return
      try {
        const small = new URL(url)
        small.pathname += '/scale-to-width-down/84'
        small.searchParams.set('format', 'png')
        const r = await fetch(small, { headers: HEADERS, signal: AbortSignal.timeout(60_000) })
        colors[name] = buttonColor(readPng(Buffer.from(await r.arrayBuffer())))
      } catch (e) {
        console.log(`No color for ${name}: ${String(e)}`) // their element's color until then
      }
    }),
  )
}
writeFileSync(new URL('genshin-colors.json', LISTS), `${JSON.stringify(Object.fromEntries(Object.entries(colors).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`)
writeFileSync(new URL('genshin-cutoff.json', LISTS), `${JSON.stringify([...cutOff].sort(), null, 2)}\n`)

// The next patch's characters. Rules in announced.ts.
const HOYOLAB = 'https://bbs-api-os.hoyolab.com/community/post/wapi/'
const GENSHIN_OFFICIAL = '1015537'

/** Tries a few times: one hiccup is no reason to report anything. */
async function hoyolab<T>(path: string): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      const r = await fetch(HOYOLAB + path, { headers: { ...HEADERS, 'x-rpc-language': 'en-us' }, signal: AbortSignal.timeout(30_000) })
      const { data } = (await r.json()) as { data: T | null }
      if (!r.ok || !data) throw new Error(`${r.status}, no posts`)
      return data
    } catch (e) {
      if (tries === 3) throw e
      await new Promise((done) => setTimeout(done, tries * 3000))
    }
  }
}

/** The announcements since a patch came out. They're only looked for in its first weeks. */
async function announcements(start: string): Promise<Announcement[]> {
  type Post = { post_id: string; created_at: number; content?: string; structured_content?: string }
  const day = (p: Post) => new Date(p.created_at * 1000).toISOString().slice(0, 10)
  const end = new Date(Date.parse(start) + (ANNOUNCED_BY + 2) * 86_400_000).toISOString().slice(0, 10)
  const posts: Post[] = []
  for (let page = 0, offset = ''; page < 6; page++) {
    const data = await hoyolab<{ list: { post: Post }[]; next_offset: string; is_last: boolean }>(`userPost?uid=${GENSHIN_OFFICIAL}&size=50${offset && `&offset=${offset}`}`)
    posts.push(...data.list.map((p) => p.post))
    if (data.is_last || !data.list.length || day(posts.at(-1)!) < start) break
    offset = data.next_offset
  }
  const found: Announcement[] = []
  // The list cuts texts off, so each is opened, a few at a time.
  for (const part of chunks(posts.filter((p) => day(p) >= start && day(p) <= end), 4))
    await Promise.all(
      part.map(async ({ post_id }) => {
        const { post } = await hoyolab<{ post: { post: Post; image_list?: { url: string }[] } }>(`getPostFull?post_id=${post_id}`)
        // Some have their text only in here.
        const pieces = JSON.parse(post.post.structured_content || '[]') as { insert: unknown }[]
        const who = introduced(post.post.content ?? '') ?? introduced(pieces.map((p) => (typeof p.insert === 'string' ? p.insert : ' ')).join(''))
        const art = post.image_list?.[0]?.url
        if (who) found.push({ ...who, day: day(post.post), ...(art && { art }) })
      }),
    )
  return found
}

const [version, start] = versions.filter(([, day]) => day <= today).at(-1)!
const announcedFile = new URL('genshin-announced.json', LISTS)
const age = (Date.parse(today) - Date.parse(start)) / 86_400_000
const posts = await (age > ANNOUNCED_BY + 2 ? Promise.resolve([]) : announcements(start)).catch((e: unknown) => {
  problems.push(`HoYoverse's announcements can't be read (${e instanceof Error ? e.message : String(e)}). The upcoming characters stay as they were.`)
  return null
})
const next = nextAnnounced({ before: JSON.parse(readFileSync(announcedFile, 'utf8')) as AnnouncedCharacter[], posts, released: characters, patch: { version, start }, today })
problems.push(...next.problems)
// Weapon and rarity aren't in the announcements. The wiki has them once HoYoverse has shown them, usually around the livestream.
const announced = await Promise.all(
  next.list.map(async (c) => {
    const got = await wiki<{ query: { pages: WikiPage[] } }>({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: c.name })
    return { ...c, ...announcedDetails(got.query.pages[0]) }
  }),
)
writeFileSync(announcedFile, announced.length ? linesJson(announced) : '[]\n')
console.log(`announced: ${announced.map((c) => c.name).join(', ') || 'nobody'}`)

// Their portraits, cut out of the announcement until the wiki has the final one. The wide picture (1200x675) has the face
// in about the same place every time: right on 10 of the 11 characters from Luna VIII to 7.4. If one looks bad, replace the
// file by hand: it's kept until they're out. Who isn't upcoming anymore is cleared out.
const FACE = 'x-oss-process=image/crop,x_430,y_20,w_400,h_400/resize,w_160/format,webp'
const UPCOMING_ART = new URL('upcoming/', ART)
mkdirSync(UPCOMING_ART, { recursive: true })
const artFile = (name: string) => `${gearArtKey(name)}.webp`
for (const file of readdirSync(UPCOMING_ART)) if (!announced.some((c) => artFile(c.name) === file)) rmSync(new URL(file, UPCOMING_ART))
for (const { name, art } of announced) {
  const file = new URL(artFile(name), UPCOMING_ART)
  if (existsSync(file) || !art) continue
  try {
    if (!new URL(art).hostname.endsWith('.hoyolab.com')) throw new Error('not from HoYoLAB')
    const r = await fetch(`${art}?${FACE}`, { headers: HEADERS, signal: AbortSignal.timeout(30_000) })
    const data = Buffer.from(await r.arrayBuffer())
    if (!r.ok || data.toString('latin1', 8, 12) !== 'WEBP') throw new Error(`${r.status}, not a picture`)
    writeFileSync(file, data)
  } catch (e) {
    console.log(`No picture yet: ${name} (${String(e)})`)
  }
}

const TMP = new URL('../../tmp/', import.meta.url)
mkdirSync(TMP, { recursive: true })
writeFileSync(new URL('gear-problems.md', TMP), problems.map((p) => `- ${p}\n`).join(''))
const newSets = named.map((s) => `- ${s.name}: "${s.short}"${s.unsure ? ' (**ambiguous, needs a better one**)' : ''}`)
writeFileSync(new URL('gear-new-sets.md', TMP), newSets.length ? `The short names picked for new artifact sets, used to name builds. To change one, edit \`short\` in \`src/games/gear/genshin-sets.json\`; it's kept from then on. Otherwise just close this.\n\n${newSets.join('\n')}\n` : '')
for (const s of newSets) console.log(`short name ${s}`)
for (const p of problems) console.log(`! ${p}`)
