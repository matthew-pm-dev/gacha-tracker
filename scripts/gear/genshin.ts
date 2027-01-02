// Genshin's artifact sets, characters and their pictures, from its wiki, and the next patch's characters (announced.ts).
import { existsSync, readFileSync } from 'node:fs'
import { genshinGear } from '../../src/games/gear/genshin.ts'
import { withShortNames } from '../../src/calc/setnames.ts'
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import type { GearCharacter, GearSet } from '../../src/games/gear/types.ts'
import { introduced, nextAnnounced, type Announcement, type Rhythm } from './announced.ts'
import { artFolder, chunks, LISTS, openWiki, pickColors, save, saveJson, savePictures, withSetColors, type Findings, type WantedPicture } from './frame.ts'
import { announcedDetails, cardTitles, charactersOf, setsOf, withBuffs } from './genshin-parse.ts'
import { announcements, hoyolab, knownAnnounced, saveAnnounced, saveUpcomingArt, type Post } from './hoyolab.ts'
import { goneNames, outBy, versionsOf, type WikiPage } from './parse.ts'

const wiki = openWiki('https://genshin-impact.fandom.com/api.php')
const ART = artFolder('genshin')

const GENSHIN_OFFICIAL = '1015537'
/** After the patch, and everyone is out 3 weeks into theirs. */
const RHYTHM: Rhythm = { early: 0, secondHalf: 21 }

/** Who the posts announce. The list cuts texts off, so each is opened, a few at a time. */
async function announcedIn(posts: Post[]): Promise<Announcement[]> {
  const found: Announcement[] = []
  for (const part of chunks(posts, 4))
    await Promise.all(
      part.map(async ({ id, day }) => {
        const { post } = await hoyolab<{ post: { post: { content?: string; structured_content?: string }; image_list?: { url: string }[] } }>(`getPostFull?post_id=${id}`)
        // Some have their text only in here.
        const pieces = JSON.parse(post.post.structured_content || '[]') as { insert: unknown }[]
        const who = introduced(post.post.content ?? '') ?? introduced(pieces.map((p) => (typeof p.insert === 'string' ? p.insert : ' ')).join(''))
        const art = post.image_list?.[0]?.url
        if (who) found.push({ ...who, day, ...(art && { art }) })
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
  save('genshin-sets.json', 'artifact sets', await withSetColors(wiki, sets, knownSets, (piece) => `Item ${piece}.png`), 50)
  save('genshin-characters.json', 'characters', characters, 100)

  // The namecards for friendship 10, behind the top of a character's page. Two go by another name there. The Traveler has no
  // friendship, so theirs is the achievement card with two stars, for the twins.
  const CARDS_BY_HAND = { Tartaglia: 'Childe: Foul Legacy', 'Arataki Itto': 'Itto: Oni Face', Traveler: 'Achievement: Orbits' }
  const cards = cardTitles(characters.map((c) => c.name), await wiki.titlesIn('Character Namecards'), CARDS_BY_HAND)
  for (const c of characters) if (!cards.has(c.name)) console.log(`No namecard yet: ${c.name}`)

  // Small copies, already scaled down by the wiki: twice as wide as they're shown, or nearly.
  const SMALL = 48
  const PROFILE = 572
  const SIDE = 80
  const cardFile = (title: string) => `Namecard Background ${title.replace(':', '')}.png`
  const wanted: WantedPicture[] = [
    ...[...characters.map((c) => c.name), ...Object.values(genshinGear.looks).flatMap((l) => l.names)].map((name) => ({ file: `characters/${gearArtKey(name)}`, title: `${name} Icon.png`, width: 160 })),
    // The game's own small portraits for who wears something, in the corner of an artifact.
    ...[...characters.map((c) => c.name), ...Object.values(genshinGear.looks).flatMap((l) => l.names)].map((name) => ({ file: `sides/${gearArtKey(name)}`, title: `${name} Side Icon.png`, width: SIDE })),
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
  // Fetched again, a picture is without the top that was added (scripts/art/genshin-tops.py), which then does it again.
  const withTops = Object.entries(genshinGear.tops ?? {}).filter(([name]) => existsSync(new URL(`profiles/${gearArtKey(name)}.webp`, ART)))
  const cutOff = await savePictures(wiki, ART, genshinGear, wanted)
  saveJson('genshin-colors.json', await pickColors(wiki, genshinGear.colors, [...cards].map(([name, title]) => ({ name, title: cardFile(title) }))))
  saveJson('genshin-cutoff.json', [...cutOff].sort())
  saveJson('genshin-tops.json', Object.fromEntries(withTops))

  // The next patch's characters. Rules in announced.ts.
  const [version, start] = versions.filter(([, day]) => day <= today).at(-1)!
  const before = knownAnnounced('genshin')
  const patch = { version, start }
  const posts = await announcements({ uid: GENSHIN_OFFICIAL, before, patch, rhythm: RHYTHM, today, problems, read: announcedIn })
  const next = nextAnnounced({ before, posts, released: characters, patch, today, rhythm: RHYTHM })
  problems.push(...next.problems)
  // Weapon and rarity aren't in the announcements. The wiki has them once HoYoverse has shown them, usually around the livestream.
  const announced = await Promise.all(
    next.list.map(async (c) => {
      const got = await wiki.ask<{ query: { pages: WikiPage[] } }>({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: c.name })
      return { ...c, ...announcedDetails(got.query.pages[0]) }
    }),
  )
  saveAnnounced('genshin', announced)
  // The wide picture (1200x675) has the face in about the same place every time: right on 10 of the 11 characters from Luna VIII to 7.4.
  const portraits = await saveUpcomingArt(ART, announced, { x: 430, y: 20, side: 400, width: 160 })
  return { problems, newSets: named, portraits }
}
