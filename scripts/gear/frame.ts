// What the updater does the same way for every game: asking a wiki, saving lists and pictures without ever losing any.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { GearConfig, GearSet } from '../../src/games/gear/types.ts'
import { buttonColor } from './color.ts'
import { cutAtTop, linesJson, type WikiPage } from './parse.ts'
import { readPng } from './png.ts'
import { setColor } from './setcolor.ts'

export const HEADERS = { 'User-Agent': 'gacha-tracker-import/1.0' }
export const LISTS = new URL('../../src/games/gear/', import.meta.url)
export const artFolder = (game: string) => new URL(`../../src/assets/gear/${game}/`, import.meta.url)

/** What one game's update found that someone should look at. */
export interface Findings {
  /** For one GitHub issue, as sentences. */
  problems: string[]
  /** New sets with the short names picked for them. */
  newSets: { name: string; short?: string; unsure?: boolean }[]
  /** Who got a portrait cut out of their announcement. It can miss the face. */
  portraits: string[]
}

export const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

type Files = { query: { pages: { title: string; imageinfo?: { url: string }[] }[] } }

/** One game's wiki. `address`: its api.php. */
export function openWiki(address: string) {
  const ask = async <T>(query: Record<string, string>): Promise<T> => {
    const r = await fetch(`${address}?format=json&formatversion=2&${new URLSearchParams(query)}`, { headers: HEADERS, signal: AbortSignal.timeout(60_000) })
    if (!r.ok) throw new Error(`${r.status} from the wiki`)
    return (await r.json()) as T
  }
  const membersOf = async (category: string, namespace: string) => {
    const list = await ask<{ query: { categorymembers: { title: string }[] } }>({ action: 'query', list: 'categorymembers', cmtitle: `Category:${category}`, cmnamespace: namespace, cmlimit: '500' })
    return list.query.categorymembers.map((m) => m.title)
  }
  const titlesIn = (category: string) => membersOf(category, '0')
  /** The categories inside one. */
  const categoriesIn = async (category: string) => (await membersOf(category, '14')).map((t) => t.slice('Category:'.length))

  async function pagesIn(category: string): Promise<WikiPage[]> {
    const pages: WikiPage[] = []
    for (const titles of chunks(await titlesIn(category), 40)) {
      const got = await ask<{ query: { pages: WikiPage[] } }>({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.join('|') })
      pages.push(...got.query.pages)
    }
    return pages
  }

  /** Where pictures are, by title. The ones it doesn't have are missing. */
  async function picturesAt(titles: string[]): Promise<Map<string, string>> {
    const urls = new Map<string, string>()
    for (const part of chunks(titles, 40)) {
      const got = await ask<Files>({ action: 'query', prop: 'imageinfo', iiprop: 'url', titles: part.map((t) => `File:${t}`).join('|') })
      for (const p of got.query.pages) if (p.imageinfo) urls.set(p.title.slice('File:'.length), p.imageinfo[0].url)
    }
    return urls
  }
  return { ask, titlesIn, categoriesIn, pagesIn, picturesAt }
}
export type Wiki = ReturnType<typeof openWiki>

/** Saves a list if it changed. It never gets much shorter by itself. */
export function save(file: string, what: string, list: object[], least: number) {
  const url = new URL(file, LISTS)
  const before = existsSync(url) ? readFileSync(url, 'utf8').replace(/\r/g, '') : '[]'
  const known = (JSON.parse(before) as unknown[]).length
  if (list.length < Math.max(least, known)) throw new Error(`Only ${list.length} ${what} found, there were ${known}`)
  const text = linesJson(list)
  if (text !== before) writeFileSync(url, text)
  console.log(`${what}: ${list.length}${text === before ? ', nothing new' : ', saved'}`)
}

/** The height the whole profile art is measured in (`faces` in the settings). */
const FULL_PROFILE = 1320

/** A picture to have. By `width` or `height`, already scaled down by the wiki. */
export interface WantedPicture {
  /** Folder and name, without the ending. */
  file: string
  title: string
  width?: number
  height?: number
  /** Someone's profile art: also checks whether it's cut off flat at the top. */
  profileOf?: string
}

/** Fetches the pictures that are missing: delete one to get it again. Returns whose profile art is cut off at the top. */
export async function savePictures(wiki: Wiki, art: URL, cfg: Pick<GearConfig, 'faces' | 'cutOff'>, wanted: WantedPicture[]): Promise<Set<string>> {
  const missing = wanted.filter((w) => !existsSync(new URL(`${w.file}.webp`, art)))
  for (const folder of new Set(wanted.map((w) => w.file.split('/')[0]))) mkdirSync(new URL(folder, art), { recursive: true })
  const urls = await wiki.picturesAt(missing.map((w) => w.title))
  let saved = 0
  const cutOff = new Set(cfg.cutOff)
  for (const part of chunks(missing, 6))
    await Promise.all(
      part.map(async (w) => {
        const url = urls.get(w.title)
        if (!url) return console.log(`No picture yet: ${w.title}`)
        const copy = async (format: 'webp' | 'png') => {
          const small = new URL(url)
          small.pathname += w.width ? `/scale-to-width-down/${w.width}` : `/scale-to-height-down/${w.height}`
          small.searchParams.set('format', format)
          const r = await fetch(small, { headers: HEADERS, signal: AbortSignal.timeout(60_000) })
          if (!r.ok) throw new Error(`${w.title}: ${r.status}`)
          return Buffer.from(await r.arrayBuffer())
        }
        const data = await copy('webp')
        if (data.toString('latin1', 8, 12) !== 'WEBP') throw new Error(`${w.title}: not a picture`)
        if (w.profileOf && w.height) {
          // Only what's in sight counts: the box starts 435px left of the face. As a PNG, since Node can't read WebP.
          const { usual, others } = cfg.faces
          const scale = w.height / FULL_PROFILE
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
        writeFileSync(new URL(`${w.file}.webp`, art), data)
        saved++
      }),
    )
  console.log(`pictures: ${saved} new`)
  return cutOff
}

/** The color of the buttons on each character's page, to go with their card. Picked once: hand changes are kept. */
export async function pickColors(wiki: Wiki, known: Record<string, string>, cards: { name: string; title: string }[]): Promise<Record<string, string>> {
  const colors = { ...known }
  const colorless = cards.filter((c) => !colors[c.name])
  const urls = await wiki.picturesAt(colorless.map((c) => c.title))
  for (const part of chunks(colorless, 6))
    await Promise.all(
      part.map(async ({ name, title }) => {
        const url = urls.get(title)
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
  return Object.fromEntries(Object.entries(colors).sort(([a], [b]) => (a < b ? -1 : 1)))
}

/** The color of each set's art, from the pictures of its pieces. Picked once: hand changes are kept. Only for sets worth saving builds of (4★ and up). */
export async function withSetColors(wiki: Wiki, sets: GearSet[], before: GearSet[], titleOf: (piece: string) => string): Promise<GearSet[]> {
  const had = new Map(before.map((s) => [s.name, s.color]))
  const colored = sets.map((s) => ({ ...s, ...(had.get(s.name) && { color: had.get(s.name) }) }))
  for (const s of colored) {
    if (s.color || (s.stars ?? 0) < 4) continue
    try {
      const urls = await wiki.picturesAt(Object.values(s.pieces).map(titleOf))
      // Before all of them are there, a later run does it.
      if (urls.size < Object.keys(s.pieces).length) continue
      const pictures = await Promise.all(
        [...urls.values()].map(async (url) => {
          const small = new URL(url)
          small.pathname += '/scale-to-width-down/128'
          small.searchParams.set('format', 'png')
          const r = await fetch(small, { headers: HEADERS, signal: AbortSignal.timeout(60_000) })
          if (!r.ok) throw new Error(String(r.status))
          return readPng(Buffer.from(await r.arrayBuffer()))
        }),
      )
      s.color = setColor(pictures)
      console.log(`color of ${s.name}: ${s.color}`)
    } catch (e) {
      console.log(`No color for ${s.name}: ${String(e)}`) // a plain one until then
    }
  }
  return colored
}

export const saveJson = (file: string, data: unknown) => writeFileSync(new URL(file, LISTS), `${JSON.stringify(data, null, 2)}\n`)
