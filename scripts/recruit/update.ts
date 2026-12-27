// Keeps the recruitment helper's operator list current. Run by .github/workflows/recruit.yml every
// day, or by hand: `node scripts/recruit/update.ts`. Two files from the game's own data (about 22 MB
// before compression). If they can't be read or don't add up, the list stays and the job fails.
// When updates stop coming, that goes in tmp/recruit-problems.md, for a GitHub issue.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { RecruitFile } from '../../src/games/recruit/types.ts'
import { recruitData, recruitJson, staleProblems, type Character, type GachaTable } from './parse.ts'

const REPO = 'ArknightsAssets/ArknightsGamedata'
const FOLDER = 'en/gamedata/excel/'
const DATA = `https://raw.githubusercontent.com/${REPO}/master/${FOLDER}`
const HISTORY = `https://api.github.com/repos/${REPO}/commits?per_page=1&path=${FOLDER}gacha_table.json`
const FILE = new URL('../../src/games/recruit/arknights.json', import.meta.url)
const PROBLEMS = new URL('../../tmp/recruit-problems.md', import.meta.url)

// The token is only for GitHub's own address, where it raises the limit on requests.
const token = process.env.GH_TOKEN

async function read<T>(url: string): Promise<T> {
  const headers: Record<string, string> = { 'User-Agent': 'gacha-tracker-import/1.0' }
  if (token && url.startsWith('https://api.github.com/')) headers.Authorization = `Bearer ${token}`
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(90_000) })
      if (!r.ok) throw new Error(`${r.status} for ${url}`)
      return (await r.json()) as T
    } catch (e) {
      if (attempt === 3) throw e
      await new Promise((done) => setTimeout(done, 3000 * attempt))
    }
  }
}

const saved = JSON.parse(readFileSync(FILE, 'utf8')) as RecruitFile
const [gacha, characters, history] = [
  await read<GachaTable>(`${DATA}gacha_table.json`),
  await read<Record<string, Character>>(`${DATA}character_table.json`),
  await read<{ commit: { committer: { date: string } } }[]>(HISTORY),
]
const sourceUpdated = history[0].commit.committer.date.slice(0, 10)
const data = recruitData(gacha, characters)
const names = (d: Pick<RecruitFile, 'operators'>) => d.operators.map((o) => o[0]).sort().join()
const changed = names(data) === names(saved) ? saved.changed : sourceUpdated
const text = recruitJson({ ...data, changed })
if (readFileSync(FILE, 'utf8').replace(/\r/g, '') === text) console.log('Recruitment: nothing new')
else {
  writeFileSync(FILE, text)
  console.log(`Recruitment: saved ${data.operators.length} operators`)
}

const problems = staleProblems(new Date().toISOString().slice(0, 10), sourceUpdated, changed)
mkdirSync(new URL('.', PROBLEMS), { recursive: true })
writeFileSync(PROBLEMS, problems.map((p) => `- ${p}\n`).join(''))
console.log(`Source updated ${sourceUpdated}, operators last changed ${changed}`, ...problems)
