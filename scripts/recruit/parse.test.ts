import { describe, expect, it } from 'vitest'
import { recruitData, type Character, type GachaTable } from './parse.ts'

const unit = (name: string, tier: number, profession = 'WARRIOR', position = 'MELEE', tagList: string[] | null = ['DPS']): Character => ({ name, rarity: `TIER_${tier}`, profession, position, tagList })
const characters: Record<string, Character> = {
  char_1: unit('Lancet-2', 1, 'MEDIC', 'RANGED', ['Robot']),
  char_2: unit('Two', 2),
  char_3: unit('Three', 3),
  char_4: unit("'Justice' Four", 4),
  char_5: unit('Five', 5),
  char_6: unit('Six', 6, 'SNIPER', 'RANGED', null),
  token_1: unit('Five', 5, 'TOKEN'),
}
const gacha: GachaTable = {
  gachaTags: ['Guard', 'Sniper', 'Medic', 'Melee', 'Ranged', 'DPS', 'Robot', 'Top Operator', 'Senior Operator'].map((tagName, i) => ({ tagId: i + 1, tagName })),
  recruitDetail: '<@rc.title>Recruit Rules</>\n\n★\n<@rc.eml>Lancet-2</>\n-----\n★★\nTwo\n-----\n★★★\nThree\n-----\n★★★★\nJustice Four\n-----\n★★★★★\nFive\n-----\n★★★★★★\nSix',
  recruitRarityTable: { 230: { rarityStart: 0, rarityEnd: 3 }, 240: { rarityStart: 1, rarityEnd: 4 }, 540: { rarityStart: 2, rarityEnd: 4 } },
  specialTagRarityTable: { 8: [5], 9: [4] },
}

describe('recruitData', () => {
  it('gives each operator their class, position and tags', () => {
    const { operators } = recruitData(gacha, characters)
    expect(operators).toHaveLength(6)
    expect(operators[0]).toEqual(['Lancet-2', 1, ['Medic', 'Ranged', 'Robot']])
    expect(operators[3]).toEqual(['Justice Four', 4, ['Guard', 'Melee', 'DPS']])
    expect(operators[5]).toEqual(['Six', 6, ['Sniper', 'Ranged']])
  })
  it('stops when something does not add up', () => {
    expect(() => recruitData(gacha, { ...characters, char_5: unit('Renamed', 5) })).toThrow('Five (5★) matches 0')
    expect(() => recruitData(gacha, { ...characters, char_3: unit('Three', 3, 'WARRIOR', 'MELEE', ['New']) })).toThrow('unknown tag: New')
    expect(() => recruitData({ ...gacha, recruitDetail: 'moved' }, characters)).toThrow('no 1★ found')
    expect(() => recruitData({ ...gacha, recruitRarityTable: { ...gacha.recruitRarityTable, 540: { rarityStart: 1, rarityEnd: 4 } } }, characters)).toThrow('9:00')
    expect(() => recruitData({ ...gacha, recruitRarityTable: { ...gacha.recruitRarityTable, 240: { rarityStart: 0, rarityEnd: 4 } } }, characters)).toThrow('3:50')
    expect(() => recruitData({ ...gacha, specialTagRarityTable: { 8: [5] } }, characters)).toThrow('special tags')
  })
})
