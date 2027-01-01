// Genshin's artifact sets, characters and their pictures, from its wiki, and the next patch's characters (announced.ts).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { genshinGear } from '../../src/games/gear/genshin.ts'
import { withShortNames } from '../../src/calc/setnames.ts'
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import type { AnnouncedCharacter, GearCharacter, GearSet } from '../../src/games/gear/types.ts'
import { ANNOUNCED_BY, introduced, nextAnnounced, type Announcement } from './announced.ts'
import { artFolder, chunks, HEADERS, LISTS, openWiki, pickColors, save, saveJson, savePictures, type Findings, type WantedPicture } from './frame.ts'
import { announcedDetails, cardTitles, charactersOf, setsOf, withBuffs } from './genshin-parse.ts'
import { goneNames, linesJson, outBy, versionsOf, type WikiPage } from './parse.ts'

const wiki = openWiki('https://genshin-impact.fandom.com/api.php')
const ART = artFolder('genshin')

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

export async function updateGenshin(): Promise<Findings> {
  const today = new Date().toISOString().slice(0, 10)
  const versions = versionsOf(readFileSync(new URL('../versions.ts', LISTS), 'utf8'), 'genshin')
  const problems: string[] = []
  const knownSets = JSON.parse(readFileSync(new URL('genshin-sets.json', LISTS), 'utf8')) as GearSet[]
  const readSets = setsOf(await wiki.pagesIn('Artifact Sets'), versions)
  const gone = goneNames(knownSets, readSets)
  if (gone.length) {
    const added = goneNames(readSets, knownSets)
    problems.push(`These artifact sets aren't on the wiki under their name anymore: ${gone.join(', ')}. ${added.length ? `New there: ${added.join(', ')}. ` : ''}The list of sets stays as it was. If a name was corrected, artifacts saved under the old one have to be moved along when the list changes.`)
  }
  // Their short names, for naming builds. New ones are guessed and go in tmp/gear-new-sets.md, for a GitHub issue of their own.
  const { sets, added: named } = withShortNames(gone.length ? knownSets : readSets, knownSets)
  const knownCharacters = (JSON.parse(readFileSync(new URL('genshin-characters.json', LISTS), 'utf8')) as GearCharacter[]).map((c) => c.name)
  const characters = withBuffs(outBy(charactersOf(await wiki.pagesIn('Playable Characters')), today, knownCharacters), await wiki.pagesIn('Additional Talents'), versions)
  save('genshin-sets.json', 'artifact sets', sets, 50)
  save('genshin-characters.json', 'characters', characters, 100)

  // The namecards for friendship 10, behind the top of a character's page. Two go by another name there. The Traveler has no
  // friendship, so theirs is the achievement card with two stars, for the twins.
  const CARDS_BY_HAND = { Tartaglia: 'Childe: Foul Legacy', 'Arataki Itto': 'Itto: Oni Face', Traveler: 'Achievement: Orbits' }
  const cards = cardTitles(characters.map((c) => c.name), await wiki.titlesIn('Character Namecards'), CARDS_BY_HAND)
  for (const c of characters) if (!cards.has(c.name)) console.log(`No namecard yet: ${c.name}`)

  // Small copies, already scaled down by the wiki: twice as wide as they're shown, or nearly.
  const SMALL = 48
  const PROFILE = 446
  const SIDE = 80
  const cardFile = (title: string) => `Namecard Background ${title.replace(':', '')}.png`
  const wanted: WantedPicture[] = [
    ...[...characters.map((c) => c.name), ...Object.values(genshinGear.adaptive).flatMap((a) => a.looks)].map((name) => ({ file: `characters/${gearArtKey(name)}`, title: `${name} Icon.png`, width: 160 })),
    // The game's own small portraits for who wears something, in the corner of an artifact.
    ...[...characters.map((c) => c.name), ...Object.values(genshinGear.adaptive).flatMap((a) => a.looks)].map((name) => ({ file: `sides/${gearArtKey(name)}`, title: `${name} Side Icon.png`, width: SIDE })),
    ...[...cards].map(([name, title]) => ({ file: `cards/${gearArtKey(name)}`, title: cardFile(title), width: 840 })),
    // The Traveler has none there: theirs were made by hand (docs/LOADOUTS.md). By height: how wide they are differs.
    ...characters.filter((c) => !(c.name in genshinGear.adaptive)).map(({ name }) => ({ file: `profiles/${gearArtKey(name)}`, title: `${name} Profile.png`, height: PROFILE, profileOf: name })),
    ...sets.flatMap((s) => Object.values(s.pieces)).map((name) => ({ file: `pieces/${gearArtKey(name)}`, title: `Item ${name}.png`, width: 128 })),
    ...['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'].map((e) => ({ file: `icons/${gearArtKey(e)}`, title: `Element ${e}.png`, width: SMALL })),
    ...['Flower of Life', 'Plume of Death', 'Sands of Eon', 'Goblet of Eonothem', 'Circlet of Logos'].map((s) => ({ file: `icons/${gearArtKey(s)}`, title: `Icon ${s}.png`, width: 64 })),
    ...['Health', 'Attack', 'Defense', 'Elemental Mastery', 'Energy Recharge', 'Critical Hit', 'Healing', 'Physical', 'Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'].map((s) => ({
      file: `icons/stat-${gearArtKey(s)}`, title: `Icon Attribute ${s}.png`, width: SMALL,
    })),
    ...['Sword', 'Claymore', 'Polearm', 'Bow', 'Catalyst'].map((w) => ({ file: `icons/${gearArtKey(w)}`, title: `Icon ${w}.png`, width: SMALL })),
  ]
  const cutOff = await savePictures(wiki, ART, genshinGear, wanted)
  saveJson('genshin-colors.json', await pickColors(wiki, genshinGear.colors, [...cards].map(([name, title]) => ({ name, title: cardFile(title) }))))
  saveJson('genshin-cutoff.json', [...cutOff].sort())

  // The next patch's characters. Rules in announced.ts.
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
      const got = await wiki.ask<{ query: { pages: WikiPage[] } }>({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: c.name })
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
  return { problems, newSets: named }
}
