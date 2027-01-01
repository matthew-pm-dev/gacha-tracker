// Keeps the gear sets, characters and their pictures current, for the Loadouts tab. Each game has its own rules
// (genshin.ts, zzz.ts); what they share is in frame.ts.
// By hand: `node scripts/gear/update.ts`, or with a game's name for only that one. If a game's wiki can't be read or
// something looks off, this goes on with the next game and fails at the end: tmp/gear-failed.txt says which, so gear.yml can undo what's half done.
// Pictures are only fetched when they're missing: delete one to get it again.
// Smaller problems (a known set's name is gone from the wiki, announcements can't be read) don't stop a game: they go in
// tmp/gear-problems.md, which gear.yml turns into a GitHub issue.
import { mkdirSync, writeFileSync } from 'node:fs'
import { gearArtKey } from '../../src/games/gear/artkey.ts'
import type { Findings } from './frame.ts'
import { updateGenshin } from './genshin.ts'
import { updateZzz } from './zzz.ts'

const games: Record<string, { name: string; update: () => Promise<Findings> }> = {
  genshin: { name: 'Genshin', update: updateGenshin },
  zzz: { name: 'ZZZ', update: updateZzz },
}
const only = process.argv[2]
if (only && !games[only]) throw new Error(`No such game: ${only}`)

const problems: string[] = []
const newSets: string[] = []
const portraits: string[] = []
const failed: string[] = []
for (const [id, { name, update }] of Object.entries(games)) {
  if (only && id !== only) continue
  console.log(`-- ${name}`)
  try {
    const found = await update()
    problems.push(...found.problems.map((p) => `${name}: ${p}`))
    newSets.push(...found.newSets.map((s) => `- ${name}, ${s.name}: "${s.short}"${s.unsure ? ' (**ambiguous, needs a better one**)' : ''}, in \`src/games/gear/${id}-sets.json\``))
    portraits.push(...found.portraits.map((p) => `- ${name}, ${p}: \`src/assets/gear/${id}/upcoming/${gearArtKey(p)}.webp\``))
  } catch (e) {
    console.error(`${name} failed:`, e)
    failed.push(id)
  }
}

const TMP = new URL('../../tmp/', import.meta.url)
mkdirSync(TMP, { recursive: true })
writeFileSync(new URL('gear-failed.txt', TMP), failed.map((id) => `${id}\n`).join(''))
writeFileSync(new URL('gear-problems.md', TMP), problems.map((p) => `- ${p}\n`).join(''))
writeFileSync(new URL('gear-new-sets.md', TMP), newSets.length ? `The short names picked for new sets, used to name builds. To change one, edit \`short\` in the file; it's kept from then on. Otherwise just close this.\n\n${newSets.join('\n')}\n` : '')
writeFileSync(new URL('gear-new-portraits.md', TMP), portraits.length ? `Cut out of HoYoverse's announcements, always at the same place, and already on the site. If a face is missing or off, replace the picture by hand (square, 160 to 200 pixels): it's kept until they're out. Otherwise just close this.\n\n${portraits.join('\n')}\n` : '')
for (const s of newSets) console.log(`short name ${s}`)
for (const p of problems) console.log(`! ${p}`)
if (failed.length) process.exitCode = 1
