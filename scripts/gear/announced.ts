// The next patch's characters, going by HoYoverse's own announcements ("drip marketing"): a post per character within
// days of a patch, for the patch after it. Nothing else counts: no leaks, no beta data, no roadmaps.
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
const daysSince = (day: string, today: string) => Math.round((Date.parse(today) - Date.parse(day)) / DAY)
/** Announcements came 2 to 9 days after a patch, from 5.3 to 7.3. */
export const ANNOUNCED_BY = 14
/** A patch's second half starts 3 weeks in. */
const SECOND_HALF = 21

/**
 * The new list. They stay until they're out, which can be in the second half of the patch. `posts`: announcements since
 * the first day of the patch that's out, null when they couldn't be read.
 */
export function nextAnnounced({ before, posts, released, patch, today }: {
  before: AnnouncedCharacter[]
  posts: Announcement[] | null
  released: Pick<GearCharacter, 'name'>[]
  patch: { version: string; start: string }
  today: string
}): { list: AnnouncedCharacter[]; problems: string[] } {
  const isOut = (name: string) => released.some((r) => isWho(name, r.name))
  const list = before.filter((c) => !isOut(c.name))
  for (const p of posts ?? [])
    if (p.day >= patch.start && !isOut(p.name) && !list.some((c) => c.name === p.name)) list.push({ name: p.name, ...(p.element && { element: p.element }), announced: p.day, ...(p.art && { art: p.art }) })

  const age = daysSince(patch.start, today)
  const problems = list.filter((c) => c.announced < patch.start && age > SECOND_HALF + 3).map((c) => `${c.name} was announced for ${patch.version}, but the wiki doesn't list them as playable yet.`)
  if (posts && age >= ANNOUNCED_BY && !list.some((c) => c.announced >= patch.start)) problems.push(`No new characters announced since ${patch.version} came out. The announcements may look different now.`)
  return { list: list.sort((a, b) => a.name.localeCompare(b.name, 'en')), problems }
}
