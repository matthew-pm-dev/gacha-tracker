// HoYoverse's own posts on HoYoLAB, for who is announced (announced.ts), and their portraits out of the pictures there.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import type { AnnouncedCharacter } from '../../src/games/gear/types.ts'
import { ANNOUNCED_BY, daysSince, firstPost, type Announcement, type Rhythm } from './announced.ts'
import { HEADERS, LISTS } from './frame.ts'
import { linesJson } from './parse.ts'

const HOYOLAB = 'https://bbs-api-os.hoyolab.com/community/post/wapi/'

/** Tries a few times: one hiccup is no reason to report anything. */
export async function hoyolab<T>(path: string): Promise<T> {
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

export interface Post {
  id: string
  subject: string
  day: string
  /** The pictures in it. Posts with a video have none. */
  images: string[]
}

/** An official account's posts from one day to another. */
async function postsOf(uid: string, from: string, to: string): Promise<Post[]> {
  type Listed = { post: { post_id: string; subject: string; created_at: number }; image_list?: { url: string }[] | null }
  const posts: Post[] = []
  for (let page = 0, offset = ''; page < 6; page++) {
    const data = await hoyolab<{ list: Listed[]; next_offset: string; is_last: boolean }>(`userPost?uid=${uid}&size=50${offset && `&offset=${offset}`}`)
    posts.push(...data.list.map(({ post, image_list }) => ({ id: post.post_id, subject: post.subject, day: new Date(post.created_at * 1000).toISOString().slice(0, 10), images: (image_list ?? []).map((i) => i.url) })))
    if (data.is_last || !data.list.length || posts.at(-1)!.day < from) break
    offset = data.next_offset
  }
  return posts.filter((p) => p.day >= from && p.day <= to)
}

/**
 * The announcements for the next patch. They come around the start of the one that's out, so later on they're only looked
 * for while there are none. Null when they can't be read, which goes in `problems`.
 */
export async function announcements({ uid, before, patch, rhythm, today, problems, read }: {
  uid: string
  before: AnnouncedCharacter[]
  patch: { start: string }
  rhythm: Rhythm
  today: string
  problems: string[]
  /** Who the posts announce. */
  read: (posts: Post[]) => Announcement[] | Promise<Announcement[]>
}): Promise<Announcement[] | null> {
  const from = firstPost(patch.start, rhythm)
  const last = ANNOUNCED_BY + 2
  if (daysSince(patch.start, today) > last && before.some((c) => c.announced >= from)) return []
  try {
    return await read(await postsOf(uid, from, new Date(Date.parse(patch.start) + last * 86_400_000).toISOString().slice(0, 10)))
  } catch (e) {
    problems.push(`HoYoverse's announcements can't be read (${e instanceof Error ? e.message : String(e)}). The upcoming characters stay as they were.`)
    return null
  }
}

const listFile = (game: string) => new URL(`${game}-announced.json`, LISTS)
export const knownAnnounced = (game: string) => JSON.parse(readFileSync(listFile(game), 'utf8')) as AnnouncedCharacter[]
export function saveAnnounced(game: string, list: AnnouncedCharacter[]) {
  writeFileSync(listFile(game), list.length ? linesJson(list) : '[]\n')
  console.log(`announced: ${list.map((c) => c.name).join(', ') || 'nobody'}`)
}

/** HoYoLAB cuts and shrinks its pictures itself. */
const cutTo = (x: number, y: number, side: number, width: number) => `x-oss-process=image/crop,x_${x},y_${y},w_${side},h_${side}/resize,w_${width}/format,webp`

/** Where the face usually is: a square in the picture, in its own pixels. `y` from the top, or `up` from the bottom. */
export type Face = { x: number; side: number; width: number } & ({ y: number } | { up: number })

/**
 * Portraits for who is announced, cut out of the announcement until the wiki has the final one. If one looks bad, replace the
 * file by hand: it's kept until they're out. Who isn't upcoming anymore is cleared out. Returns whose are new.
 */
export async function saveUpcomingArt(art: URL, announced: AnnouncedCharacter[], face: Face): Promise<string[]> {
  const folder = new URL('upcoming/', art)
  mkdirSync(folder, { recursive: true })
  const artFile = (name: string) => `${gearArtKey(name)}.webp`
  for (const file of readdirSync(folder)) if (!announced.some((c) => artFile(c.name) === file)) rmSync(new URL(file, folder))
  const made: string[] = []
  for (const { name, art: picture } of announced) {
    const file = new URL(artFile(name), folder)
    if (existsSync(file) || !picture) continue
    try {
      if (!new URL(picture).hostname.endsWith('.hoyolab.com')) throw new Error('not from HoYoLAB')
      const get = async (process: string) => {
        const r = await fetch(`${picture}?${process}`, { headers: HEADERS, signal: AbortSignal.timeout(30_000) })
        if (!r.ok) throw new Error(`${r.status}, not a picture`)
        return Buffer.from(await r.arrayBuffer())
      }
      let y = 'y' in face ? face.y : 0
      if ('up' in face) {
        const size = JSON.parse((await get('x-oss-process=image/info')).toString()) as { ImageHeight: { value: string } }
        y = Number(size.ImageHeight.value) - face.up
        if (!(y >= 0)) throw new Error('another kind of picture')
      }
      const data = await get(cutTo(face.x, y, face.side, face.width))
      if (data.toString('latin1', 8, 12) !== 'WEBP') throw new Error('not a picture')
      writeFileSync(file, data)
      made.push(name)
    } catch (e) {
      console.log(`No picture yet: ${name} (${String(e)})`)
    }
  }
  return made
}
