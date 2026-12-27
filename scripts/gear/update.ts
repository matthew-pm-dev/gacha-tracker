// Keeps the list of Genshin's artifact sets current, with the name of every piece, for the loadout helper.
// By hand: `node scripts/gear/update.ts`. If the wiki can't be read or something looks off, the list stays and this fails.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { setsJson, setsOf, type WikiPage } from './parse.ts'

const WIKI = 'https://genshin-impact.fandom.com/api.php?format=json&formatversion=2&'
const FILE = new URL('../../src/games/gear/genshin-sets.json', import.meta.url)

async function wiki<T>(query: Record<string, string>): Promise<T> {
  const r = await fetch(WIKI + new URLSearchParams(query), { headers: { 'User-Agent': 'gacha-tracker-import/1.0' }, signal: AbortSignal.timeout(60_000) })
  if (!r.ok) throw new Error(`${r.status} from the wiki`)
  return (await r.json()) as T
}

const list = await wiki<{ query: { categorymembers: { title: string }[] } }>({ action: 'query', list: 'categorymembers', cmtitle: 'Category:Artifact Sets', cmnamespace: '0', cmlimit: '500' })
const titles = list.query.categorymembers.map((m) => m.title)
const pages: WikiPage[] = []
for (let i = 0; i < titles.length; i += 40) {
  const got = await wiki<{ query: { pages: WikiPage[] } }>({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.slice(i, i + 40).join('|') })
  pages.push(...got.query.pages)
}
const before = existsSync(FILE) ? readFileSync(FILE, 'utf8').replace(/\r/g, '') : '[]'
const sets = setsOf(pages)
const known = JSON.parse(before) as unknown[]
if (sets.length < Math.max(50, known.length)) throw new Error(`Only ${sets.length} sets found, there were ${known.length}`)
const text = setsJson(sets)
if (text === before) console.log('Artifact sets: nothing new')
else {
  writeFileSync(FILE, text)
  console.log(`Artifact sets: saved ${sets.length}`)
}
