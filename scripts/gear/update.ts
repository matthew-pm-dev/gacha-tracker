// Keeps the gear sets, characters and their pictures current, for the Loadouts tab. Each game has its own rules
// (genshin.ts); what they share is in frame.ts.
// By hand: `node scripts/gear/update.ts`. If the wiki can't be read or something looks off, the lists stay and this fails.
// Pictures are only fetched when they're missing: delete one to get it again.
// Also the next patch's characters (announced.ts). If the announcements can't be read, or a known set's name is gone from
// the wiki, that list stays and the rest still goes on: problems go in tmp/gear-problems.md, which gear.yml turns into a GitHub issue.
import { mkdirSync, writeFileSync } from 'node:fs'
import type { Findings } from './frame.ts'
import { updateGenshin } from './genshin.ts'

const games: (() => Promise<Findings>)[] = [updateGenshin]

const problems: string[] = []
const named: Findings['newSets'] = []
for (const update of games) {
  const found = await update()
  problems.push(...found.problems)
  named.push(...found.newSets)
}

const TMP = new URL('../../tmp/', import.meta.url)
mkdirSync(TMP, { recursive: true })
writeFileSync(new URL('gear-problems.md', TMP), problems.map((p) => `- ${p}\n`).join(''))
const newSets = named.map((s) => `- ${s.name}: "${s.short}"${s.unsure ? ' (**ambiguous, needs a better one**)' : ''}`)
writeFileSync(new URL('gear-new-sets.md', TMP), newSets.length ? `The short names picked for new artifact sets, used to name builds. To change one, edit \`short\` in \`src/games/gear/genshin-sets.json\`; it's kept from then on. Otherwise just close this.\n\n${newSets.join('\n')}\n` : '')
for (const s of newSets) console.log(`short name ${s}`)
for (const p of problems) console.log(`! ${p}`)
