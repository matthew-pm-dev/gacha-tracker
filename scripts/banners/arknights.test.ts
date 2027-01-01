import { describe, expect, it } from 'vitest'
import { arknightsBanners, sparkShop, wikiBanners, type Operator, type Pool } from './arknights.ts'
import { mergeBanners } from './parse.ts'

// Made-up operators and banners, in the shape of the sources.
const op = (name: string, stars: number, kernel = false): Operator => ({ name, rarity: `TIER_${stars}`, itemObtainApproach: 'Recruitment & Headhunting', classicPotentialItemId: kernel ? 'x' : null })
const characters: Record<string, Operator> = {
  char_1: op('Anná', 6), char_2: op('Bo', 6), char_3: op('Cy the Old', 6), char_4: op('Vi', 5), char_5: op('Młot', 5),
  char_6: op('Kern', 6, true), char_7: op('Nel', 6, true), char_8: op('Kay', 5, true), char_9: op('Tri', 3),
  char_10: { ...op('Bo', 6), itemObtainApproach: null },
}
const at = (day: string, hour = 11) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`) / 1000
const pool = (gachaRuleType: string, start: string, end: string, over: Partial<Pool> = {}): Pool => ({ gachaPoolId: `X_${start}`, gachaPoolName: 'Rare Operators', gachaRuleType, openTime: at(start), endTime: at(end) - 1, ...over })
const cell = (fields: Record<string, string>) => `{{Banners cell\n${Object.entries(fields).map(([k, v]) => `|${k} = ${v}`).join('\n')}}}\n`

const series = (name: string, ...names: string[]) => `===${name}===\n${names.map((n) => `{{Limited op cell\n|operator = ${n}\n|global = 1}}\n`).join('')}`
const SERIES = series('Festival', 'Cy the Old', 'Bo') + series('Crossover', 'Anna')

const kernel = pool('CLASSIC_DOUBLE', '2026-03-03', '2026-03-17', { dynMeta: { main6RarityCharId: 'char_7', sub6RarityCharId: 'char_6', rare5CharList: ['char_8'] } })
const standard = pool('DOUBLE', '2026-03-01', '2026-03-15')
const standardCell = cell({ type: 'standard', no: '9', start: '2026/03/01 04:00:00', end: '2026/03/15 03:59:59', operators: 'Anna, Bo, Mlot' })
const read = (pools: Pool[], wiki: string, today = '2026-03-05') => arknightsBanners(pools, characters, wiki, ['Vi', 'Młot', 'Anná'], SERIES, today)

describe('Arknights banner updater', () => {
  it('takes dates from the game, on the server clock, and names from the wiki', () => {
    const r = read([standard, kernel], standardCell)
    expect(r.found.map((f) => f.banner)).toEqual([
      ['standard', '2026-03-01', '2026-03-15', ['Anná', 'Bo'], ['Młot'], 'Standard 9', '', ['2026-03-01T11:00:00Z', '2026-03-15T10:59:59Z']],
      ['kernel', '2026-03-03', '2026-03-17', ['Kern', 'Nel'], ['Kay'], '', '', ['2026-03-03T11:00:00Z', '2026-03-17T10:59:59Z']],
    ])
    expect(r.found[0].image).toBe('EN Standard Pool 9 banner.png')
    expect(r.problems).toEqual([])
    expect(r.extra.midPools).toEqual({ standard: ['Młot', 'Vi'], kernel: ['Kay'] })
    expect(r.extra.topPools).toEqual({ standard: ['Anná'], kernel: ['Kern', 'Nel'] })
  })

  it('limited: the new limited operator first, the older ones apart', () => {
    const wiki = cell({ type: 'festival', name: 'Big Day', globalstart: '2026/03/04 08:00:00', globalend: '2026/03/18 03:59:59', operators: "Anna, Bo, Cy the Old, Vi", limited: '0,1,2,0' })
    const r = read([standard, kernel, pool('LIMITED', '2026-03-04', '2026-03-18', { limitParam: { freeCount: 300 } })], standardCell + wiki)
    expect(r.found[2].banner).toEqual(['limited', '2026-03-04', '2026-03-18', ['Bo', 'Anná'], ['Vi'], 'Big Day', '', ['2026-03-04T11:00:00Z', '2026-03-18T10:59:59Z']])
    expect(r.extra.also).toEqual({ 'limited|2026-03-04': ['Cy the Old'] })
    expect(r.extra.shops).toEqual({ 'limited|2026-03-04': { 300: ['Cy the Old'] } })
    expect(r.problems).toEqual([])
  })

  it('spark shop: the older ones of the series, cheaper after some years; Celebration leaves out the newest', () => {
    const names = Array.from({ length: 10 }, (_, i) => `Op ${i}`)
    expect(sparkShop(series('Carnival', ...names), 'Op 5')).toEqual({ 300: ['Op 2', 'Op 3', 'Op 4'], 200: ['Op 0', 'Op 1'] })
    expect(sparkShop(series('Celebration', ...names), 'Op 9')).toEqual({ 300: names.slice(2, 8), 200: ['Op 0', 'Op 1'] })
    expect(sparkShop(series('Crossover', ...names), 'Op 5')).toBeNull()
  })

  it('says when a guarantee, a kind or a name is new, or an end differs', () => {
    const r = read(
      [standard, kernel, pool('LINKAGE', '2026-03-04', '2026-03-18', { gachaPoolName: 'Guests', linkageParam: { loopTarget6Count: 90 } }), pool('ODD', '2026-03-04', '2026-03-18')],
      standardCell.replace('Bo', 'Nobody').replace('2026/03/15', '2026/03/20') + cell({ type: 'weird', name: 'What', globalstart: '2026/03/04' }),
    )
    expect(r.problems).toHaveLength(5)
    expect(r.found[0].banner[2]).toBe('2026-03-15')
  })

  it('says when no standard or kernel banner is running, so the sources may have stopped', () => {
    expect(read([standard, kernel], standardCell, '2026-05-01').problems).toHaveLength(1)
  })

  it('leaves out banners without a global date, and the returning players’ one', () => {
    expect(wikiBanners(cell({ type: 'special', name: 'Later', cnstart: '2026/03/04' })).banners).toEqual([])
    expect(read([standard, kernel, pool('11', '2026-03-04', '2030-03-18', { gachaPoolId: 'RETURN_1' })], standardCell).found).toHaveLength(2)
  })

  it('lists the next standard banner before its operators are known, and fills them in even once it runs', () => {
    const before = read([standard, kernel], '').found.map((f) => f.banner)
    expect(before[0]).toEqual(['standard', '2026-03-01', '2026-03-15', [], [], '', '', ['2026-03-01T11:00:00Z', '2026-03-15T10:59:59Z']])
    const first = mergeBanners([], before, '2026-02-20').banners
    expect(first).toHaveLength(2)
    const filled = mergeBanners(first, read([standard, kernel], standardCell).found.map((f) => f.banner), '2026-03-05')
    expect(filled.problems).toEqual([])
    expect(filled.banners[0]).toEqual(['standard', '2026-03-01', '2026-03-15', ['Anná', 'Bo'], ['Młot'], 'Standard 9', '', ['2026-03-01T11:00:00Z', '2026-03-15T10:59:59Z']])
    // And they stay if the wiki is behind again.
    expect(mergeBanners(filled.banners, before, '2026-03-05').banners[0][3]).toEqual(['Anná', 'Bo'])
  })
})
