// The next patch's characters, going by HoYoverse's own announcements ("drip marketing"): a post per character around the
// start of a patch, for the patch after it. Nothing else counts: no leaks, no beta data, no roadmaps.
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import type { AnnouncedCharacter, GearCharacter } from '../../src/games/gear/types.ts'

const ELEMENTS = 'Pyro|Hydro|Electro|Cryo|Anemo|Geo|Dendro'

/** A character's announcement. `art`: the wide picture on it. */
export interface Announcement {
  name: string
  element?: string
  day: string
  art?: string
}

/**
 * Who a post introduces, if it's an announcement: those have a "◆ Name:" and a "◆ Constellation:" line. The element's
 * line is called something else for many ("Vision", "Gnosis", "Moon Wheel", "???"), so it goes by the element.
 */
export function introduced(content: string): { name: string; element?: string } | null {
  const text = content.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ')
  const name = /◆ ?Name ?: ?([^◆]{1,40}?) ?◆/.exec(text)?.[1]
  const element = new RegExp(`◆[^◆:]{1,40}: ?(${ELEMENTS})\\b`).exec(text)?.[1]
  return name && /◆ ?Constellation ?:/.test(text) ? { name, ...(element && { element }) } : null
}

/** Whether they're the same: some are announced with their full name, and out with a part of it ("Kyryll Chudomirovich Flins"). */
export const isWho = (announced: string, name: string) => `-${gearArtKey(announced)}-`.includes(`-${gearArtKey(name)}-`)

const DAY = 86_400_000
export const daysSince = (day: string, today: string) => Math.round((Date.parse(today) - Date.parse(day)) / DAY)
/** Genshin's announcements came 2 to 9 days after a patch, from 5.3 to 7.3, and ZZZ's at most 9 days after, from 2.1 to 3.4. */
export const ANNOUNCED_BY = 14

/** How a game does it, in days. `early`: how long before a patch the announcements for the one after it can come. `secondHalf`: how far into a patch its last character can come out. */
export interface Rhythm {
  early: number
  secondHalf: number
}
/** The first day that announcements for the next patch count from. Those before it were for the patch that's out. */
export const firstPost = (start: string, { early }: Rhythm) => new Date(Date.parse(start) - early * DAY).toISOString().slice(0, 10)

/**
 * The new list. They stay until they're out, which can be in the second half of the patch. `posts`: announcements since
 * `firstPost`, null when they couldn't be read. `same`: whether an announced name is a released one.
 */
export function nextAnnounced({ before, posts, released, patch, today, rhythm, same = isWho }: {
  before: AnnouncedCharacter[]
  posts: Announcement[] | null
  released: Pick<GearCharacter, 'name'>[]
  patch: { version: string; start: string }
  today: string
  rhythm: Rhythm
  same?: (announced: string, name: string) => boolean
}): { list: AnnouncedCharacter[]; problems: string[] } {
  const isOut = (name: string) => released.some((r) => same(name, r.name))
  const from = firstPost(patch.start, rhythm)
  const list = before.filter((c) => !isOut(c.name))
  for (const p of posts ?? [])
    if (p.day >= from && !isOut(p.name) && !list.some((c) => c.name === p.name)) list.push({ name: p.name, ...(p.element && { element: p.element }), announced: p.day, ...(p.art && { art: p.art }) })

  const age = daysSince(patch.start, today)
  const problems = list.filter((c) => c.announced < from && age > rhythm.secondHalf + 3).map((c) => `${c.name} was announced for ${patch.version}, but the wiki doesn't list them as playable yet.`)
  if (posts && age >= ANNOUNCED_BY && !list.some((c) => c.announced >= from)) problems.push(`No new characters announced since ${patch.version} came out. The announcements may look different now.`)
  return { list: list.sort((a, b) => a.name.localeCompare(b.name, 'en')), problems }
}
