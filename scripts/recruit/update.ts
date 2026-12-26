// Keeps the recruitment helper's operator list current. Run by .github/workflows/recruit.yml every
// day, or by hand: `node scripts/recruit/update.ts`. Two files from the game's own data (about 22 MB
// before compression). If they can't be read or don't add up, the list stays and the job fails.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { recruitData, recruitJson, type Character, type GachaTable } from './parse.ts'

const DATA = 'https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/en/gamedata/excel/'
const FILE = new URL('../../src/games/recruit/arknights.json', import.meta.url)

async function read<T>(name: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(DATA + name, { headers: { 'User-Agent': 'gacha-tracker-import/1.0' }, signal: AbortSignal.timeout(90_000) })
      if (!r.ok) throw new Error(`${r.status} for ${name}`)
      return (await r.json()) as T
    } catch (e) {
      if (attempt === 3) throw e
      await new Promise((done) => setTimeout(done, 3000 * attempt))
    }
  }
}

const data = recruitData(await read<GachaTable>('gacha_table.json'), await read<Record<string, Character>>('character_table.json'))
const text = recruitJson(data)
if (existsSync(FILE) && readFileSync(FILE, 'utf8').replace(/\r/g, '') === text) console.log('Recruitment: nothing new')
else {
  writeFileSync(FILE, text)
  console.log(`Recruitment: saved ${data.operators.length} operators`)
}
