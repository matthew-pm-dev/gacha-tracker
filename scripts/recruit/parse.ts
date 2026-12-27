// Turns the game's data files into the recruitment helper's list. Rules: docs/UTILITIES.md.
import type { RecruitData, RecruitFile, RecruitOperator } from '../../src/games/recruit/types.ts'

export interface GachaTable {
  gachaTags: { tagId: number; tagName: string }[]
  /** The in-game "Recruit Rules" text, with everyone who can be recruited under their stars. */
  recruitDetail: string
  /** By timer in minutes; rarities count from 0. */
  recruitRarityTable: Record<string, { rarityStart: number; rarityEnd: number }>
  specialTagRarityTable: Record<string, number[]>
}
export interface Character {
  name: string
  rarity: string
  profession: string
  position: string
  tagList: string[] | null
}

const CLASSES: Record<string, string> = { WARRIOR: 'Guard', SNIPER: 'Sniper', TANK: 'Defender', MEDIC: 'Medic', SUPPORT: 'Supporter', CASTER: 'Caster', SPECIAL: 'Specialist', PIONEER: 'Vanguard' }
const POSITIONS: Record<string, string> = { MELEE: 'Melee', RANGED: 'Ranged' }
const plain = (name: string) => name.replace(/['‘’"]/g, '').trim().toLowerCase()

/** Throws when anything doesn't add up: a wrong list would promise guarantees that aren't there. */
export function recruitData(gacha: GachaTable, characters: Record<string, Character>): RecruitData {
  const problems: string[] = []
  // The rules written down in src/games/recruit/arknights.ts.
  const longest = gacha.recruitRarityTable['540']
  if (longest?.rarityStart !== 2 || longest.rarityEnd !== 4) problems.push('a 9:00 timer no longer gives 3★ to 5★')
  const [short, over] = [gacha.recruitRarityTable['230'], gacha.recruitRarityTable['240']]
  if (short?.rarityStart !== 0 || short.rarityEnd !== 3 || over?.rarityStart !== 1) problems.push('3:50 is no longer the longest timer for robots (1★ to 4★)')
  const special = Object.entries(gacha.specialTagRarityTable).map(([id, r]) => `${gacha.gachaTags.find((t) => String(t.tagId) === id)?.tagName} ${r.map((x) => x + 1)}`)
  if (special.sort().join() !== 'Senior Operator 5,Top Operator 6') problems.push(`the special tags are now ${special.join(', ')}`)

  const tags = gacha.gachaTags.map((t) => t.tagName)
  const everyone = Object.entries(characters).filter(([id, c]) => id.startsWith('char_') && c.profession in CLASSES)
  const operators: RecruitOperator[] = []
  for (const [, starred, list] of gacha.recruitDetail.matchAll(/^(★+)\r?\n(.+)$/gm)) {
    const stars = starred.length
    for (const name of list.replace(/<[^>]*>/g, '').split(' / ').map((n) => n.trim())) {
      const found = everyone.filter(([, c]) => plain(c.name) === plain(name) && c.rarity === `TIER_${stars}`)
      if (found.length !== 1) {
        problems.push(`${name} (${stars}★) matches ${found.length} characters`)
        continue
      }
      const c = found[0][1]
      const has = [CLASSES[c.profession], POSITIONS[c.position], ...(c.tagList ?? [])]
      for (const t of has) if (!tags.includes(t)) problems.push(`${name} has an unknown tag: ${t}`)
      operators.push([name, stars, has])
    }
  }
  for (const stars of [1, 2, 3, 4, 5, 6]) if (!operators.some((o) => o[1] === stars)) problems.push(`no ${stars}★ found`)
  if (problems.length) throw new Error(`The recruitment data doesn't add up:\n- ${problems.join('\n- ')}`)
  return { tags, operators }
}

/** One operator per line, so changes are easy to read. */
export const recruitJson = (d: RecruitFile) =>
  `{\n  "changed": ${JSON.stringify(d.changed)},\n  "tags": ${JSON.stringify(d.tags)},\n  "operators": [\n${d.operators.map((o) => `    ${JSON.stringify(o)}`).join(',\n')}\n  ]\n}\n`

// From three years of the source's history (looked up 2026-12-26): its recruitment file is updated about every
// 14 days, at most 36 apart. Operators are added about every 92 days (mid January, April, July and October),
// at most 105 apart.
const SOURCE_DAYS = 45
const POOL_DAYS = 120

/** What to look into when updates stop coming. Says the same every day, so a closed issue isn't opened again. */
export function staleProblems(today: string, sourceUpdated: string, poolChanged: string): string[] {
  const days = (since: string) => (Date.parse(today) - Date.parse(since)) / 86_400_000
  const problems: string[] = []
  if (days(sourceUpdated) > SOURCE_DAYS)
    problems.push(`The source hasn't updated its recruitment file since ${sourceUpdated}, over ${SOURCE_DAYS} days ago. It's usually every two weeks. It may have stopped: look for another one (docs/REFERENCES.md).`)
  if (days(poolChanged) > POOL_DAYS)
    problems.push(`No operators were added to recruitment since ${poolChanged}, over ${POOL_DAYS} days ago. It's usually every three months. Check the game's news and the "Recruit Rules" in the game: either the source is behind, or the game skipped a turn.`)
  return problems
}
