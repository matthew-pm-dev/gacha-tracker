// Checks every day whether Nanoka (data from the games' own files) still answers: fan sites like it can be taken down any
// day. Run by sources.yml, or by hand: node scripts/sources/check.ts
//   tmp/sources/nanoka-last-good.txt   the last day it worked; GitHub keeps it from one run to the next
//   tmp/sources/gone.md                written once it's been gone for a week: the text of the issue
// `--pretend-gone` acts as if it had been gone for that long, to try the alert. It doesn't touch what's remembered.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { GONE_AFTER, judge, looksRight } from './sources.ts'

const SITE = 'https://static.nanoka.cc'
const HEADERS = { 'User-Agent': 'gacha-tracker-import/1.0' }
const FOLDER = new URL('../../tmp/sources/', import.meta.url)
const MEMORY = new URL('nanoka-last-good.txt', FOLDER)
const ISSUE = new URL('gone.md', FOLDER)
const pretend = process.argv.includes('--pretend-gone')

async function read(path: string): Promise<unknown> {
  const r = await fetch(`${SITE}/${path}`, { headers: HEADERS, signal: AbortSignal.timeout(20_000) })
  if (!r.ok) throw new Error(`${r.status} for ${path}`)
  return r.json()
}

/** Why it doesn't work, or nothing if it does. Three tries, so a hiccup doesn't count as a day. */
async function problem(): Promise<string> {
  let why = ''
  for (let i = 0; i < 3; i++) {
    if (i) await wait(10_000)
    try {
      const manifest = (await read('manifest.json')) as { zzz?: { live?: string } }
      if (looksRight(manifest, await read(`zzz/${manifest.zzz?.live}/character.json`))) return ''
      why = "it answers, but not with the games' data"
    } catch (e) {
      const { message, cause } = e as Error
      why = cause instanceof Error ? `${message} (${cause.message})` : message
    }
  }
  return why
}

mkdirSync(FOLDER, { recursive: true })
rmSync(ISSUE, { force: true })
const today = new Date().toISOString().slice(0, 10)
const why = pretend ? 'this is only a test' : await problem()
const remembered = pretend ? new Date(Date.parse(today) - GONE_AFTER * 86_400_000).toISOString().slice(0, 10) : existsSync(MEMORY) ? readFileSync(MEMORY, 'utf8').trim() : ''
const { lastGood, days, gone } = judge(!why, remembered, today)
if (!pretend) writeFileSync(MEMORY, lastGood)
console.log(why ? `Nanoka doesn't work: ${why}. Last worked: ${lastGood}, ${days} days ago.` : 'Nanoka works.')
if (gone)
  writeFileSync(
    ISSUE,
    `${pretend ? '**This is a test of the alert. Nanoka is fine.**\n\n' : ''}Nanoka (${SITE}) hasn't worked since ${lastGood}, so it's probably gone for good. What GitHub got today: ${why}.

**First, open https://nanoka.cc in a browser.** If it works there, it may only be blocking GitHub or have moved to another address.

**If it's gone:** the tracker keeps working, and everyone already on it keeps their data. Only new ZZZ agents miss something: recommended disc sets, the closer cut of their portrait, and the game's own short name (they get the wiki's).

**Next:** look for another site with the games' files. What we use from it is in \`docs/REFERENCES.md\`, and where: search the project for \`nanoka\`.

This closes by itself if Nanoka comes back. Closed by hand, it stays closed.
`,
  )
