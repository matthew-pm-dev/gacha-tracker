import { describe, expect, it } from 'vitest'
import type { DataBanner, PullData } from '../../src/games/pulldata/types.ts'
import { addVersion, artJobs, checkEnds, endfieldBanners, findOwner, format, mergeBanners, mergeItems, missingArt, orphanArt, ownerless, pastVersion, readBannerPage, versionInTitle, weaponType, WIKI_GAMES, type Found, type IssueRow } from './parse.ts'

const TODAY = '2030-03-10'
const page = (title: string, fields: string) => ({ title, text: `{{Wish\n${fields}\n}}` })

describe("a banner's wiki page", () => {
  it('gives the dates, rate-ups and what else can drop', () => {
    const p = page('Bright Night/2030-03-01 2', '|time_start = 2030-03-01 06:00:00\n<!--|time_start_offset = GMT+8-->\n|time_end = 2030-03-20 17:59:59\n|character_5_F = Hero’s Friend\n|character_4_F = Ann; Bob;Cy\n|character_5 = Old One\n|weapon_4 = Plain Bow')
    const f = readBannerPage(p, 'character', WIKI_GAMES.genshin)!
    expect(f.banner).toEqual(['character', '2030-03-01', '2030-03-20', ["Hero's Friend"], ['Ann', 'Bob', 'Cy'], 'Bright Night', '', ['2030-03-01T11:00:00Z', '2030-03-20T22:59:59Z']])
    expect(f.drops.filter((d) => !d.rateUp).map((d) => [d.name, d.kind, d.rarity])).toEqual([['Old One', 'character', 5], ['Plain Bow', 'weapon', 4]])
  })

  it('gives the moments it opens and closes: the server\'s clock, or the one the page names', () => {
    const times = (fields: string) => readBannerPage(page('New', `${fields}\n|agent_S_F = X`), 'character', WIKI_GAMES.zzz)!.banner[7]
    expect(times('|time_start = 2030-03-01 12:00:00\n|time_end = 2030-03-20 14:59:59')).toEqual(['2030-03-01T17:00:00Z', '2030-03-20T19:59:59Z'])
    expect(times('|time_start = 2030-03-02 11:00:00\n|time_start_offset = GMT+8\n|time_end = 2030-03-20 3:59:59\n|time_end_offset = GMT+8')).toEqual(['2030-03-02T03:00:00Z', '2030-03-19T19:59:59Z'])
    expect(times('|time_start = 2030-03-01 12:00:00\n|time_end = none')).toEqual(['2030-03-01T17:00:00Z', ''])
    expect(times('|time_start = 2030-03-01\n|time_end = 2030-03-20')).toBeUndefined()
    expect(times('|time_known = no\n|time_start = 2030-03-01 00:00:00\n|time_end = 2030-03-20 00:00:00')).toBeUndefined()
  })

  it('without a start is skipped, without an end is marked', () => {
    expect(readBannerPage(page('Overview', '|character_5_F = X'), 'character', WIKI_GAMES.genshin)).toBeNull()
    expect(readBannerPage(page('New', '|time_start = 2030-03-01\n|time_end =\n|agent_S_F = X'), 'character', WIKI_GAMES.zzz)!.banner).toEqual(['character', '2030-03-01', '', ['X'], [], 'New', 'unknown'])
  })

  it('knows the banners with their own pity by title or type', () => {
    const agents = '|type = Exclusive Channel\n|time_start = 2030-03-01\n|time_end = 2030-03-20\n|agent_S_F = X;Y;Z'
    expect(readBannerPage(page('Exclusive Rescreening/2030-03-01', agents), 'character', WIKI_GAMES.zzz)!.banner[0]).toBe('rescreening')
    expect(readBannerPage(page('Neon/2030-03-01', agents), 'character', WIKI_GAMES.zzz)!.banner[0]).toBe('character')
    const cone = '|type = Light Cone Collaboration\n|time_start = 2030-03-01\n|time_end = none\n|lightcone_5_F = L'
    expect(readBannerPage(page('Red/2030-03-01', cone), 'weapon', WIKI_GAMES.hsr)!.banner).toEqual(['collab-cone', '2030-03-01', '', ['L'], [], 'Red', 'unknown'])
  })
})

describe("the game's notices", () => {
  const banner: DataBanner = ['character', '2030-03-01', '2030-03-20', ['X'], [], 'Bright Night']
  const text = (...ends: string[]) => [{ title: 'Event Wish "Bright Night" - Boosted', text: ends.map((e) => `After the update — ${e} 17:59`).join(' ') }]
  it('confirm an end, correct it, or ask when there are several', () => {
    expect(checkEnds([banner], text('2030/03/20', '2030/04/10'), TODAY)).toEqual({ banners: [banner], log: [], problems: [] })
    expect(checkEnds([banner], text('2030/03/21'), TODAY).banners[0][2]).toBe('2030-03-21')
    const unclear = checkEnds([banner], text('2030/03/21', '2030/04/10'), TODAY)
    expect(unclear.banners).toEqual([banner])
    expect(unclear.problems).toHaveLength(1)
  })
  it('say nothing about banners that are over or not named', () => {
    expect(checkEnds([banner], text('2030/03/21'), '2030-04-01').log).toEqual([])
    expect(checkEnds([['character', '2030-03-01', '2030-03-20', ['Y'], [], 'Other']], text('2030/03/21'), TODAY).log).toEqual([])
  })
})

describe("Endfield's tables", () => {
  const cell = (kind: string, fields: Record<string, string>) => `{{${kind} cell\n${Object.entries(fields).map(([k, v]) => `|${k} = ${v}`).join('\n')}\n}}`
  const chartered = [
    cell('Banners', { name: 'Third', start: '2030/03/20 12:00:00', end: '2030/04/10 05:59:59', 'end synced': 'yes', operators: 'C, B', rateup: 'C' }),
    cell('Banners', { name: 'Second', start: '2030/03/01 12:00:00', end: '2030/03/20 11:59:59', operators: 'B, A', rateup: 'B' }),
    cell('Banners', { name: 'First', start: '2030/02/10 12:00:00', 'start synced': 'yes', end: '2030/03/01 11:59:59', operators: 'A', rateup: 'A' }),
  ]
  const banners = (list: string[]) => `==Chartered==\n${list.join('\n')}\n==Special==\n${cell('Banners', { name: 'Again', start: '2030/03/01 12:00:00', end: '2030/04/10 11:59:59', 'end synced': 'yes', operators: 'Z' })}\n${cell('Banners', { name: 'Pick one', start: '2030/03/01 12:00:00', end: '2030/03/05 05:59:59', operators: 'Y, Z' })}\n`
  const row = (Name: string, Type: string, WeaponsFeatured: string, AsiaStartTime: string, AsiaEndTime: string, over: Partial<IssueRow> = {}): IssueRow => ({ Name, Type, WeaponsFeatured, AsiaStartTime, AsiaEndTime, AmeuStartTime: AsiaStartTime, AmeuEndTime: AsiaEndTime, ...over })
  const issues = [
    // Opens with the version, like the first banner, but the table has America's at its own clock.
    row('A Issue', 'Limited Issue', 'Sword A', '2030-02-10 04:00:00', '2030-03-30 03:59:00', { AmeuStartTime: '2030-02-10 17:00:00', Weapons6Star: 'Sword A;Old Sword', Image: 'A Issue.png' }),
    row('Z Issue', 'RE-Factor Issue', 'Sword Z', '2030-03-01 04:00:00', '2030-04-09 21:59:00', { AmeuStartTime: '2030-03-01 17:00:00' }),
    row('Y Issue', 'RE-Factor Issue', 'Sword Y', '2030-03-01 04:00:00', '2030-03-20 03:59:00', { AmeuStartTime: '2030-03-01 17:00:00', AmeuEndTime: '2030-03-20 16:59:00' }),
    row('Always Issue', 'Standard Issue', 'X', '2030-01-01 04:00:00', ''),
  ]
  const list = (b: string[]) => endfieldBanners(banners(b), issues, TODAY).map((f) => f.banner)

  it("gives America's days, and one-operator reruns", () => {
    const l = list(chartered)
    expect(l.find((b) => b[5] === 'First')).toEqual(['character', '2030-02-09', '2030-03-01', ['A'], [], 'First', '', ['2030-02-10T04:00:00Z', '2030-03-01T16:59:00Z']])
    expect(l.find((b) => b[5] === 'Third')).toEqual(['character', '2030-03-20', '2030-04-09', ['C'], [], 'Third', 'estimate', ['2030-03-20T17:00:00Z', '']])
    expect(l.find((b) => b[5] === 'Again')?.[0]).toBe('rerun')
    expect(l.some((b) => b[5] === 'Pick one' || b[5] === 'Always')).toBe(false)
  })

  it('weapon issues: their picture, what they can give, and when reruns end', () => {
    const found = endfieldBanners(banners(chartered), issues, TODAY)
    const a = found.find((f) => f.banner[5] === 'A')!
    expect([a.image, a.drops.map((d) => [d.name, d.rateUp])]).toEqual(['A Issue.png', [['Sword A', true], ['Old Sword', false]]])
    expect(found.find((f) => f.banner[5] === 'Y')!.banner).toEqual(['weapon', '2030-03-01', '2030-03-20', ['Sword Y'], [], 'Y', '', ['2030-03-01T17:00:00Z', '2030-03-20T16:59:00Z']])
    // With the version update: certain for reruns, and the same for the operator.
    expect(found.find((f) => f.banner[5] === 'Z')!.banner).toEqual(['weapon', '2030-03-01', '2030-04-09', ['Sword Z'], [], 'Z', '', ['2030-03-01T17:00:00Z', '2030-04-09T21:59:00Z']])
    expect(found.find((f) => f.banner[5] === 'Again')!.banner.slice(2)).toEqual(['2030-04-09', ['Z'], [], 'Again', '', ['2030-03-01T17:00:00Z', '2030-04-09T21:59:00Z']])
  })

  it('reports reruns that would go on past their version, not first runs', () => {
    const versions = (EndTime: string) => [{ StartTime: '2030-02-10 04:00:00', EndTime }, { StartTime: '', EndTime: '' }]
    const found = endfieldBanners(banners(chartered), issues, TODAY)
    expect(pastVersion(found, issues, versions('2030-04-09 22:00:00'), TODAY)).toEqual([])
    const late = pastVersion(found, issues, versions('2030-04-02 22:00:00'), TODAY)
    expect(late.map((l) => l.split(' (')[0])).toEqual(['Again', 'Z'])
    expect(pastVersion(found, issues, versions(''), TODAY)).toEqual([])
  })

  it('ends a weapon issue with the third Chartered banner, whatever the wiki guesses', () => {
    expect(list(chartered).find((b) => b[5] === 'A')).toEqual(['weapon', '2030-02-09', '2030-04-09', ['Sword A'], [], 'A', 'estimate', ['2030-02-10T04:00:00Z', '']])
    expect(list(chartered.slice(1)).find((b) => b[5] === 'A')).toEqual(['weapon', '2030-02-09', '', ['Sword A'], [], 'A', 'unknown', ['2030-02-10T04:00:00Z', '']])
  })
})

describe('merging banners', () => {
  const running: DataBanner = ['character', '2030-03-01', '2030-03-20', ['X'], [], 'Now']
  const coming: DataBanner = ['character', '2030-03-20', '2030-04-10', ['Y'], [], 'Next']
  const merge = (old: DataBanner[], found: DataBanner[]) => mergeBanners(old, found, TODAY)

  it('adds new ones, fills in 4★s and corrects ends', () => {
    const now: DataBanner = ['character', '2030-03-01', '2030-03-21', ['X'], ['a', 'b'], 'Now']
    expect(merge([running], [now, coming]).banners).toEqual([now, coming])
  })

  it('keeps what the source left out or lists in another order', () => {
    const full: DataBanner = ['weapon', '2030-03-01', '2030-03-20', ['X', 'Y'], ['a', 'b'], 'Now']
    expect(merge([full], [['weapon', '2030-03-01', '', ['Y', 'X'], [], 'Now', 'unknown']]).banners).toEqual([full])
    expect(merge([full], [['weapon', '2030-03-01', '2030-03-20', ['Y', 'X'], ['b', 'a'], 'Now']])).toEqual({ banners: [full], log: [], problems: [] })
    expect(merge([running], [coming]).banners).toEqual([running, coming])
  })

  it('adds the times, and keeps one only as long as its day', () => {
    const timed: DataBanner = ['character', '2030-03-01', '2030-03-20', ['X'], [], 'Now', '', ['2030-03-01T17:00:00Z', '2030-03-20T19:59:59Z']]
    expect(merge([running], [timed]).banners).toEqual([timed])
    expect(merge([timed], [running]).banners).toEqual([timed])
    expect(merge([timed], [['character', '2030-03-01', '2030-03-25', ['X'], [], 'Now']]).banners[0].slice(2)).toEqual(['2030-03-25', ['X'], [], 'Now', '', ['2030-03-01T17:00:00Z', '']])
    expect(merge([timed], [['character', '2030-03-01', '', ['X'], [], 'Now', 'unknown', ['2030-03-01T17:00:00Z', '']]]).banners).toEqual([timed])
  })

  it('never moves a banner that started, but reports it; a day off is only the time zone', () => {
    const moved = merge([running], [['character', '2030-03-04', '2030-03-20', ['X'], [], 'Now']])
    expect(moved.banners).toEqual([running])
    expect(moved.problems).toHaveLength(1)
    const other = merge([running], [['character', '2030-03-01', '2030-03-20', ['Z'], [], 'Now']])
    expect([other.banners, other.problems.length]).toEqual([[running], 1])
    const dayOff = merge([running], [['character', '2030-03-02', '2030-03-22', ['X'], [], 'Now']])
    expect(dayOff.banners).toEqual([['character', '2030-03-01', '2030-03-22', ['X'], [], 'Now']])
    expect(dayOff.problems).toEqual([])
  })

  it('moves or drops one nobody can have pulled on yet', () => {
    const later: DataBanner = ['character', '2030-03-22', '2030-04-10', ['Y'], [], 'Next']
    expect(merge([coming], [later]).banners).toEqual([later])
    expect(merge([running, coming], [running]).banners).toEqual([running])
  })

  it('leaves long finished banners alone, and tells apart ones that share a name', () => {
    const old: DataBanner = ['weapon', '2029-12-01', '2029-12-20', ['X'], [], 'Again']
    expect(merge([old], [['weapon', '2029-12-01', '2029-12-25', ['X'], ['a'], 'Again']]).banners).toEqual([old])
    const twin: DataBanner = ['weapon', '2029-12-01', '2029-12-20', ['Y'], [], 'Again']
    expect(merge([old], [twin, old]).banners).toEqual([old, twin])
  })
})

const DATA: PullData = {
  banners: [],
  items: { character: { 5: ['Old', 'Past'], 4: ['Ann'] }, weapon: { 5: ['Bow of Old'], 4: ['Plain Bow'] } },
  standard: { character: ['Old'], weapon: [] },
  filler: {},
  midPool: { '': ['Ann'] },
  owners: { 'Bow of Old': 'Old' },
}

describe('merging items', () => {
  const found: Found[] = [
    {
      banner: ['character', '2030-03-01', '2030-03-20', ['New'], ['Bob'], 'Now'],
      drops: [
        { name: 'New', kind: 'character', rarity: 5, rateUp: true },
        { name: 'Bob', kind: 'character', rarity: 4, rateUp: true },
        { name: 'Old', kind: 'character', rarity: 5, rateUp: false },
        { name: 'Past', kind: 'character', rarity: 5, rateUp: false },
      ],
    },
    { banner: ['character', '2030-03-20', '2030-04-10', ['New'], [], 'Next'], drops: [{ name: 'Bob', kind: 'character', rarity: 4, rateUp: false }] },
  ]
  it('adds new items, and what can come at random from its first banner on', () => {
    const { data } = mergeItems(DATA, found, 5, true)
    expect(data.items.character).toEqual({ 5: ['New', 'Old', 'Past'], 4: ['Ann', 'Bob'] })
    expect(data.midPool).toEqual({ '': ['Ann'], '2030-03-20': ['Bob'] })
    expect(data.lossOnly).toEqual({ Past: '2030-03-01' })
    expect(data.standard).toEqual(DATA.standard)
    expect(mergeItems(data, found, 5, true)).toEqual({ data, log: [], problems: [] })
  })
  it('keeps the rarity it knows, and reports only rate-ups', () => {
    const wrong = (rateUp: boolean): Found[] => [{ banner: found[0].banner, drops: [{ name: 'Ann', kind: 'character', rarity: 5, rateUp }] }]
    expect(mergeItems(DATA, wrong(false), 5, true)).toEqual({ data: DATA, log: [], problems: [] })
    expect(mergeItems(DATA, wrong(true), 5, true).problems).toHaveLength(1)
  })
})

describe('banner art', () => {
  const running: DataBanner = ['character', '2030-03-01', '2030-03-20', ['Új • X'], [], 'Now']
  const weapon: DataBanner = ['weapon', '2030-03-01', '', ['S', 'T'], [], 'Blades', 'unknown']
  const over: DataBanner = ['character', '2030-02-01', '2030-02-20', ['Y'], [], 'Before']
  const found: Found[] = [running, weapon, over].map((banner) => ({ banner, drops: [], image: `${banner[5]}.png` }))
  const files = (have: string[] = []) => artJobs('hsr', [over, running, weapon], found, new Set(have), TODAY)

  it('is fetched for running and coming banners without one, under the name the app looks for', () => {
    expect(files().map((j) => j.file)).toEqual(['character-2030-03-01-uj-x', 'weapon-2030-03-01-s-t'])
    expect(files(['character-2030-03-01-uj-x']).map((j) => j.file)).toEqual(['weapon-2030-03-01-s-t'])
    expect(artJobs('hsr', [running], [{ banner: running, drops: [] }], new Set(), TODAY)).toEqual([])
  })
  it('knows where the subject is; HSR characters have splash art', () => {
    expect(files()[0].pictures).toEqual([{ title: 'Splash Screen Now.png' }, { title: 'Now.png', part: [0.3, 0.98] }])
    expect(files()[1].pictures).toEqual([{ title: 'Blades.png' }, { title: 'Light Cone S Artwork.png', portrait: true }])
    expect(artJobs('endfield', [['rerun', '2030-03-01', '', ['Z'], [], 'Again']], [{ banner: ['rerun', '2030-03-02', '', ['Z'], [], 'Again'], drops: [], image: 'Again banner.png' }], new Set(), TODAY)[0].pictures).toEqual([{ title: 'Again banner.png', part: [0, 0.5] }])
  })
  it('of ZZZ characters can be the announcement\'s, which has no date and needs no crop', () => {
    const agent: Found['banner'] = ['character', '2030-03-11', '', ['X'], [], 'Neon']
    const engine: Found['banner'] = ['weapon', '2030-03-11', '', ['Y'], [], 'Engine']
    const jobs = artJobs('zzz', [agent, engine], [agent, engine].map((banner) => ({ banner, drops: [], image: `${banner[5]} 2030-03-11.png` })), new Set(), TODAY)
    expect(jobs.map((j) => j.pictures)).toEqual([[{ title: 'Neon 2030-03-11.png', part: [0, 0.7] }, { title: 'Neon.png' }], [{ title: 'Engine 2030-03-11.png' }]])
  })
  it('of a banner that is gone goes too, and one missing for days is reported', () => {
    expect(orphanArt([running], ['standard', 'character-2030-03-01-uj-x', 'character-2030-03-25-gone'])).toEqual(['character-2030-03-25-gone'])
    expect(missingArt([over, running], new Set(), TODAY)).toHaveLength(1)
    expect(missingArt([running], new Set(['character-2030-03-01-uj-x']), TODAY)).toEqual([])
    expect(missingArt([running], new Set(), '2030-03-03')).toEqual([])
  })
})

describe('weapon owners', () => {
  const data: PullData = {
    ...DATA,
    items: { character: { 5: ['Old', 'New', 'Newer'] } },
    banners: [['character', '2030-03-01', '', ['New'], [], 'a'], ['character', '2030-03-01', '', ['Newer'], [], 'b'], ['weapon', '2030-03-01', '', ['Sword'], [], 'c']],
  }
  it('come from the page, or from the only character that fits', () => {
    expect(ownerless(data)).toEqual(['Sword'])
    expect(findOwner(data, 'Sword', '|characters = New')).toBe('New')
    expect(findOwner(data, 'Sword', '')).toBeUndefined()
    expect(findOwner(data, 'Sword', '', { Sword: 'Claymore', New: 'Bow', Newer: 'Claymore' })).toBe('Newer')
    expect(findOwner({ ...data, owners: { X: 'New' } }, 'Sword', '')).toBe('Newer')
  })
  it('reads weapon types', () => {
    expect(weaponType('|weapon = Bow\n|type = Playable')).toBe('Bow')
    expect(weaponType('|type = Claymore')).toBe('Claymore')
  })
})

describe('versions', () => {
  const file = "const V = {\n  // a\n  hsr: [\n    ['4.0', '2030-01-01'], // note\n    ['4.1', '2030-02-10'],\n  ],\n  zzz: [\n    ['1.0', '2030-01-01'],\n  ],\n}\n"
  it('are added once they are out, and nothing else changes', () => {
    expect(addVersion(file, 'hsr', '4.2', '2030-03-10', TODAY).file).toBe(file.replace("'2030-02-10'],\n", "'2030-02-10'],\n    ['4.2', '2030-03-10'],\n"))
    expect(addVersion(file, 'hsr', '4.2', '2030-03-11', TODAY)).toEqual({ file })
    expect(addVersion(file, 'hsr', '4.1', '2030-02-10', TODAY)).toEqual({ file })
    expect(addVersion(file, 'hsr', '4.1', '2030-02-11', TODAY).problem).toContain('2030-02-11')
    expect(addVersion(file, 'hsr', '4.2', '2030-02-01', TODAY).problem).toContain("isn't newer")
  })
  it('are read from the patch notes title', () => {
    expect(versionInTitle('Version 7.3 "Some Name" Update Details')).toBe('7.3')
    expect(versionInTitle('Known Issues')).toBeUndefined()
  })
})

it('the file keeps everything', () => {
  const data: PullData = { ...DATA, banners: [['character', '2030-03-01', '', ['A "B"'], [], 'x', 'unknown']], midStandard: ['Ann'], lossOnly: { Past: '2030-01-01' } }
  expect(JSON.parse(format(data))).toEqual(data)
})
