import { describe, expect, it } from 'vitest'
import { endfield } from '../games/endfield'
import { genshin } from '../games/genshin'
import { hi3 } from '../games/hi3'
import { loadPullData, type PullData } from '../games/pulldata'
import type { Banner, Pull } from '../db/types'
import { copyNames, maxedNames, pullRows } from './pulls'
import { bannersNow, choiceFromData, correctedRuns, cyclesLeft, fillerNeeds, fillerPools, fillerPulls, findRun, maxedChoices, missingMids, newRun, openSlots, pullDate, quickPicks, recentRuns, runNow, searchItems, setPity, standardChoices, validItems } from './session'

const G = genshin.pulls!
const E = endfield.pulls!

// A small slice of the Genshin data (the real file is generated from the wikis).
const data: PullData = {
  banners: [
    ['character', '2026-09-23', '2026-10-14', ['Vesna'], ['Diona', 'Faruzan', 'Chongyun'], 'Ballad of the Snow'],
    ['weapon', '2026-09-23', '2026-10-14', ['Beyond the Chrysalis', 'Hymn of the Maelstrom'], ['Favonius Lance', 'The Bell'], 'Epitome Invocation'],
    ['character', '2026-08-12', '2026-09-22', ['Odette'], ['Noelle'], 'Tide'],
  ],
  items: {
    character: { 5: ['Vesna', 'Odette', 'Diluc', 'Jean'], 4: ['Diona', 'Faruzan', 'Chongyun', 'Noelle'] },
    weapon: { 5: ['Beyond the Chrysalis', 'Hymn of the Maelstrom'], 4: ['Favonius Lance', 'The Bell'], 3: ['Cool Steel', 'Slingshot'] },
  },
  standard: { character: ['Diluc', 'Jean'], weapon: [] },
  filler: { weapon: ['Cool Steel', 'Slingshot'] },
}

let seq = 0
function run(over: Partial<Banner> & Pick<Banner, 'id' | 'name' | 'startDate'>): Banner {
  return { gameId: 'genshin', type: 'character', featured: [], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: '', updatedAt: '', ...over }
}
function pull(bannerId: string, n: number, name: string, rarity: number, over: Partial<Pull> = {}): Pull {
  seq++
  return { id: `p${seq}`, gameId: 'genshin', bannerId, n, name, rarity, kind: 'character', createdAt: String(seq).padStart(4, '0'), ...over }
}

describe('picking a banner', () => {
  it('lists the banners running today, then the standard banner', () => {
    const now = bannersNow(G, data, '2026-09-30')
    expect(now.map((b) => b.name)).toEqual(['Vesna', 'Beyond the Chrysalis & Hymn of the Maelstrom', 'Standard Wish'])
    expect(bannersNow(G, data, '2026-09-22').map((b) => b.name)).toEqual(['Odette', 'Standard Wish'])
  })

  // The next one opens at noon on the day the last one ends, and a patch's first one the evening before its day.
  const timed: PullData = {
    ...data,
    banners: [
      ['character', '2026-08-12', '2026-09-22', ['Odette'], [], 'Tide', '', ['2026-08-12T17:00:00Z', '2026-09-22T16:59:59Z']],
      ['character', '2026-09-22', '2026-10-13', ['Vesna'], [], 'Ballad', '', ['2026-09-22T17:00:00Z', '2026-10-13T19:59:59Z']],
      ['character', '2026-10-14', '2026-11-03', ['Diluc'], [], 'Patch', '', ['2026-10-14T03:00:00Z', '']],
      ['character', '2026-10-14', '2026-11-03', ['Jean'], [], 'Patch too', '', ['2026-10-14T03:00:00Z', '']],
    ],
  }
  it('goes by the time a banner opens and closes, where it is known', () => {
    const at = (today: string, time: string) => bannersNow(G, timed, today, Date.parse(time)).map((b) => b.name).slice(0, -1)
    expect(at('2026-09-22', '2026-09-22T05:00:00Z')).toEqual(['Odette'])
    expect(at('2026-09-22', '2026-09-22T16:59:00Z')).toEqual(['Odette'])
    expect(at('2026-09-22', '2026-09-22T17:00:00Z')).toEqual(['Vesna'])
    expect(at('2026-10-13', '2026-10-13T21:00:00Z')).toEqual([])
    expect(at('2026-10-13', '2026-10-14T03:00:00Z')).toEqual(['Diluc', 'Jean'])
    // No closing time: the whole day.
    expect(at('2026-11-03', '2026-11-04T04:00:00Z')).toEqual(['Diluc', 'Jean'])
    expect(at('2026-11-04', '2026-11-04T08:00:00Z')).toEqual([])
  })

  it('carries pity over between banners pulled on the evening before their first day', () => {
    const today = '2026-10-13'
    const now = Date.parse('2026-10-14T04:00:00Z')
    const [diluc, jean] = bannersNow(G, timed, today, now)
    const first = run({ id: 'd', ...newRun(G, diluc, [], [], today, now), pulls: 30 })
    expect(first).toMatchObject({ startDate: '2026-10-14', pulledFrom: today })
    expect(newRun(G, jean, [first], [], today, now).startPity).toBe(30)
  })

  it('a banner listed without an end date runs until the next one of its type starts', () => {
    const noEnds: PullData = { ...data, banners: data.banners.map(([t, s, , f, m, n]) => [t, s, '', f, m, n]) }
    expect(bannersNow(G, noEnds, '2026-09-22').map((b) => [b.name, b.endDate])).toEqual([
      ['Odette', '2026-09-22'],
      ['Standard Wish', ''],
    ])
    expect(bannersNow(G, noEnds, '2026-12-01').map((b) => b.name)).toEqual(['Vesna', 'Beyond the Chrysalis & Hymn of the Maelstrom', 'Standard Wish'])
  })

  it('marks end dates that are estimates, and keeps a banner with an unknown end running past the next one', () => {
    const list: PullData = {
      ...data,
      banners: [
        ['weapon', '2026-01-01', '', ['Beyond the Chrysalis'], [], 'First', 'unknown'],
        ['weapon', '2026-02-01', '2026-02-20', ['Hymn of the Maelstrom'], [], 'Second', 'estimate'],
      ],
    }
    expect(bannersNow(G, list, '2026-02-10').map((b) => [b.name, b.endDate, b.endNote]).slice(0, 2)).toEqual([
      ['Hymn of the Maelstrom', '2026-02-20', 'estimate'],
      ['Beyond the Chrysalis', '', 'unknown'],
    ])
    expect(bannersNow(G, list, '2026-02-21')[0].name).toBe('Beyond the Chrysalis')
  })

  it('counts the banner cycles left while an Endfield weapon banner has no end date', () => {
    const list: PullData = {
      ...data,
      banners: [
        ['character', '2026-01-01', '2026-01-20', ['Before'], [], ''],
        ['character', '2026-01-21', '2026-02-10', ['A'], [], ''],
        ['character', '2026-02-11', '2026-03-01', ['B'], [], ''],
        ['rerun', '2026-01-21', '2026-01-25', ['R'], [], ''],
      ],
    }
    const left = (today: string, end = '') => cyclesLeft(E, list, choiceFromData(E, ['weapon', '2026-01-22', end, ['Blade'], [], '', end ? undefined : 'unknown']), today)
    expect(left('2026-02-10')).toBe(3) // the first one's last day
    expect(left('2026-02-11')).toBe(2)
    expect(left('2026-03-02')).toBe(1) // the last one isn't known yet
    expect(left('2026-02-11', '2026-03-20')).toBeUndefined()
    expect(cyclesLeft(G, list, choiceFromData(G, ['weapon', '2026-01-22', '', ['Blade'], [], '', 'unknown']), '2026-02-11')).toBeUndefined()
  })

  it("Endfield reruns don't share pity with the normal banners", async () => {
    const list = (await loadPullData('endfield'))!
    const now = bannersNow(E, list, '2026-12-20')
    expect(now.filter((b) => b.type !== 'standard').map((b) => `${b.type}: ${b.name}`)).toEqual([
      'rerun: Rossi',
      'weapon: Lupine Scarlet',
      'weapon: Sweet Deal',
      'character: Kay',
      'weapon: Lunar Calling',
      'weapon: Jade Vessel',
    ])
    const kay = run({ id: 'kay', name: 'Kay', startDate: '2026-11-24', featured: ['Kay'], pulls: 30 })
    expect(newRun(E, now[0], [kay], []).startPity).toBe(0)
    const rossi = run({ id: 'rossi', name: 'Rossi', type: 'rerun', startDate: '2026-12-16', featured: ['Rossi'], pulls: 50 })
    expect(newRun(E, { ...now[3], name: 'Next', featured: ['Next'], startDate: '2027-01-06' }, [kay, rossi], []).startPity).toBe(30)
  })

  it('continues a run already logged for the banner, and starts a new one where the history leaves off', () => {
    const odette = run({ id: 'o', name: 'Odette', startDate: '2026-08-12', featured: ['Odette'], pulls: 60 })
    const ps = [pull('o', 50, 'Diluc', 5)] // lost at 50: 10 pity, guaranteed
    const vesna = bannersNow(G, data, '2026-09-30').find((b) => b.name === 'Vesna')!
    expect(findRun(G, [odette], vesna)).toBeUndefined()
    expect(newRun(G, vesna, [odette], ps)).toMatchObject({ name: 'Vesna', startPity: 10, startGuaranteed: true, pulls: 0, featuredMinor: ['Diona', 'Faruzan', 'Chongyun'] })
    const odetteChoice = bannersNow(G, data, '2026-09-01').find((b) => b.name === 'Odette')!
    expect(findRun(G, [odette], odetteChoice)?.id).toBe('o')
    // Standard: one ongoing run, whatever its date.
    const std = run({ id: 's', name: 'Standard Wish', type: 'standard', startDate: '2026-01-05' })
    expect(findRun(G, [odette, std], bannersNow(G, data, '2026-09-30').at(-1)!)?.id).toBe('s')
  })
})

describe('picking a banner without a built-in list', () => {
  const H = hi3.pulls!
  const versions: [string, string][] = [['1.0', '2026-01-01'], ['1.1', '2026-02-12'], ['1.2', '2026-03-26']]
  const runs = [
    run({ id: 'old', type: 'battlesuit', name: 'Old Suit', startDate: '2026-01-01', featured: ['Old Suit'] }),
    run({ id: 'new', type: 'battlesuit', name: 'New Suit', startDate: '2026-02-12', featured: ['New Suit'] }),
    run({ id: 'gear', type: 'equipment', name: 'Old Gear', startDate: '2026-01-01', featured: ['Old Gear'] }),
    run({ id: 'elf', type: 'elf', name: 'Elf', startDate: '2026-02-12', featured: ['Elf'] }),
  ]

  it("limited supplies aren't standard banners", () => {
    expect(standardChoices(H)).toEqual([])
    expect(standardChoices(G).map((c) => c.type)).toEqual(['standard'])
  })

  it("offers this version's newest run of each type, never a retired type", () => {
    const now = recentRuns(H, runs, versions, '2026-03-01')
    expect(now.map((c) => c.name)).toEqual(['New Suit'])
    expect(findRun(H, runs, now[0])?.id).toBe('new')
    expect(recentRuns(H, runs, versions, '2026-04-01')).toEqual([])
  })

  it('a new banner of the same type gets its own run', () => {
    expect(findRun(H, runs, { type: 'battlesuit', name: 'Next Suit', startDate: '2026-03-26', endDate: '', featured: ['Next Suit'], featuredMinor: [], title: '' })).toBeUndefined()
  })
})

describe('the HI3 banner list', () => {
  const H = hi3.pulls!

  it('banners change partway through a patch: Herrscher of Time left before 9.1 ended', async () => {
    const list = (await loadPullData('hi3'))!
    const on = (day: string) => bannersNow(H, list, day).map((b) => `${b.type}: ${b.name}`)
    expect(on('2026-11-25')).toContain('battlesuit: Herrscher of Time')
    expect(on('2026-12-10')).not.toContain('battlesuit: Herrscher of Time')
    expect(on('2026-12-10')).toContain('ascension: Behold! Fate-Defying Dragon')
    expect(on('2026-12-24')).toEqual(expect.arrayContaining(['equipment: Feather-Decked Terminal', 'astralop: Vita', 'ascension: Lone Planetfarer']))
    expect(on('2026-12-24').some((n) => n.includes('Herrscher of Time'))).toBe(false)
  })

  it('a new Divine Key comes before the reruns, also ones that start later', async () => {
    const list = (await loadPullData('hi3'))!
    expect(bannersNow(H, list, '2026-12-24').map((b) => b.name).slice(0, 3)).toEqual(['Feather-Decked Terminal', 'Behold! Fate-Defying Dragon', 'Draconic Sky-Scorching Fury'])
    expect(bannersNow(H, list, '2026-11-05').map((b) => b.name).slice(0, 2)).toEqual(['Herrscher of Time', 'Key of Mirroring'])
  })

  it('quick picks: only what the banner gives, whatever was pulled before', async () => {
    const list = (await loadPullData('hi3'))!
    const old = pull('x', 1, 'Off-rate Gear', 4, { kind: 'weapon' })
    const picks = (name: string, type: string) => {
      const b = bannersNow(H, list, '2026-12-24').find((c) => c.name === name && c.type === type)!
      return quickPicks(H, list, run({ ...b, id: 'n' }), [old]).map((i) => i.name)
    }
    expect(picks('Feather-Decked Terminal', 'equipment')).toHaveLength(4)
    expect(picks('Behold! Fate-Defying Dragon', 'battlesuit')).toEqual(['Behold! Fate-Defying Dragon'])
    expect(picks('Vita', 'astralop')).toEqual(['Vita', "Einstein's Torus x30"])
  })

  it('materials never get a dupe tag', () => {
    const r = run({ id: 'v', type: 'astralop', name: 'Vita', startDate: '2026-12-24', featured: ['Vita'], pulls: 9 })
    const torus = (n: number) => pull('v', n, "Einstein's Torus x30", 4, { kind: 'astralop' })
    expect(pullRows(H, [r], [torus(2), torus(5), pull('v', 9, 'Vita', 5, { kind: 'astralop' })]).map((x) => x.dupe.label)).toEqual([null, null, 'New'])
  })

  it('finds a run saved under another name by what it features, and leaves its stigmata alone', () => {
    const list: PullData = { ...data, banners: [['equipment', '2026-03-26', '2026-05-07', ["Knight's Key"], ['Sage (T)', 'Sage (M)', 'Sage (B)'], '']] }
    const saved = run({ id: 'k', type: 'equipment', name: 'New Suit Equipment', startDate: '2026-03-26', featured: ['Knight’s Key'], featuredMinor: ['Sage (T)'] })
    expect(findRun(H, [saved], bannersNow(H, list, '2026-04-01')[0])?.id).toBe('k')
    expect(correctedRuns(H, list, [saved], [])).toEqual([])
  })

  it('Ascension Supply pity starts over on the next one; Battlesuit Supply pity carries', () => {
    const next = (type: string) =>
      newRun(H, { type, name: 'B', startDate: '2026-04-01', endDate: '', featured: ['B'], featuredMinor: [], title: '' }, [run({ id: 'a', type, name: 'A', startDate: '2026-03-01', featured: ['A'], pulls: 40 })], []).startPity
    expect(next('ascension')).toBe(0)
    expect(next('battlesuit')).toBe(40)
  })
})

describe('the pull counter', () => {
  it('+1 and +10 open the next pull numbers', () => {
    expect(openSlots({ pulls: 12 }, 10)).toEqual([13, 14, 15, 16, 17, 18, 19, 20, 21, 22])
    expect(openSlots({ pulls: 0 }, 1)).toEqual([1])
  })

  it('typing the pity seen in game moves the carried-in pity, or the count after a 5★', () => {
    const r = run({ id: 'r', name: 'Vesna', startDate: '2026-09-23', startPity: 5, pulls: 10 })
    expect(setPity(G, r, [], 22)).toEqual({ startPity: 12, pulls: 10 })
    expect(setPity(G, r, [], 4)).toEqual({ startPity: 0, pulls: 4 })
    const ps = [pull('r', 8, 'Vesna', 5)]
    expect(setPity(G, r, ps, 7)).toEqual({ startPity: 5, pulls: 15 })
    expect(runNow(G, { ...r, ...setPity(G, r, ps, 7) }, ps).pity).toBe(7)
  })
})

describe('quick picks and search', () => {
  it('featured first, then the standard pool; recent 4★s only without 4★ rate-ups', () => {
    const r = run({ id: 'r', name: 'Vesna', startDate: '2026-09-23', featured: ['Vesna'], featuredMinor: ['Diona', 'Faruzan'] })
    const hist = [pull('x', 1, 'Noelle', 4), pull('x', 2, 'Cool Steel', 3, { kind: 'weapon' }), pull('x', 3, 'The Bell', 4, { kind: 'weapon' })]
    expect(quickPicks(G, data, r, hist).map((i) => i.name)).toEqual(['Vesna', 'Diona', 'Faruzan', 'Diluc', 'Jean'])
    const bare = { ...r, featuredMinor: [] }
    expect(quickPicks(G, data, bare, hist).map((i) => i.name)).toEqual(['Vesna', 'The Bell', 'Noelle', 'Diluc', 'Jean'])
    expect(quickPicks(G, data, bare, hist).find((i) => i.name === 'The Bell')).toEqual({ name: 'The Bell', rarity: 4, kind: 'weapon' })
    // Just a few: the latest, each once.
    const many = Array.from({ length: 30 }, (_, i) => pull('x', i, `Old ${i % 15}`, 4))
    expect(quickPicks(G, data, bare, many).filter((i) => i.rarity === 4).map((i) => i.name)).toEqual([14, 13, 12, 11, 10, 9, 8, 7].map((i) => `Old ${i}`))
    // Another banner's limited 5★ can't drop here.
    const odette = pull('x', 4, 'Odette', 5)
    expect(quickPicks(G, data, r, [...hist, odette]).map((i) => i.name)).not.toContain('Odette')
  })

  it("offers the last two limiteds on Endfield's Chartered banners, pulled before or not, and none on reruns", () => {
    const list: PullData = {
      banners: [['character', '2026-01-01', '', ['A'], [], ''], ['character', '2026-02-01', '', ['B'], [], ''], ['rerun', '2026-02-10', '', ['Z'], [], ''], ['character', '2026-03-01', '', ['C'], [], ''], ['character', '2026-04-01', '', ['D'], [], '']],
      items: { character: { 6: ['A', 'B', 'C', 'D', 'Z', 'Std'] } },
      standard: { character: ['Std'] },
      filler: {},
    }
    const picks = (type: string, featured: string) => quickPicks(E, list, run({ id: 'e', gameId: 'endfield', type, name: featured, startDate: '2026-04-01', featured: [featured] }), [pull('y', 1, 'A', 6)]).map((i) => i.name)
    expect(picks('character', 'D')).toEqual(['D', 'C', 'B', 'Std'])
    expect(picks('rerun', 'A')).toEqual(['A', 'Std'])
  })

  it('offers past limiteds a loss can give, from the day it could and never on the standard banner', () => {
    const list: PullData = { ...data, lossOnly: { Odette: '2026-10-14', 'Hymn of the Maelstrom': '2026-10-14' } }
    const picks = (over: Partial<Banner>) => quickPicks(G, list, run({ id: 'r', name: 'Vesna', startDate: '2026-10-14', featured: ['Vesna'], ...over }), []).map((i) => i.name)
    expect(picks({})).toEqual(['Vesna', 'Diluc', 'Jean', 'Odette'])
    expect(picks({ startDate: '2026-09-23' })).toEqual(['Vesna', 'Diluc', 'Jean'])
    expect(picks({ type: 'standard', featured: [] })).toEqual(['Diluc', 'Jean'])
  })

  it('search puts names that start with the text first', () => {
    expect(searchItems(data, 'fa').map((i) => i.name)).toEqual(['Faruzan', 'Favonius Lance'])
    // Then higher rarity first.
    expect(searchItems(data, 'on').map((i) => i.name)).toEqual(['Beyond the Chrysalis', 'Chongyun', 'Diona', 'Favonius Lance'])
  })
})

describe('what a banner can give', () => {
  const list: PullData = {
    ...data,
    standard: { character: ['Diluc', 'Jean'], weapon: ['Skyward Harp'] },
    items: { ...data.items, weapon: { ...data.items.weapon, 5: [...data.items.weapon![5], 'Skyward Harp'] } },
    midPool: { '': ['Diona', 'Noelle', 'The Bell'], '2026-10-14': ['Faruzan'] },
    midStandard: ['Chongyun'],
    lossOnly: { Odette: '2026-10-14' },
  }
  const valid = (over: Partial<Banner>, d = list) => [...validItems(G, d, run({ id: 'r', name: 'r', startDate: '2026-09-23', ...over }), '2026-12-01')!].sort()
  const low = ['cool steel', 'slingshot']

  it('its rate-ups, standard units of its own kind, and the random lower ones', () => {
    expect(valid({ featured: ['Vesna'], featuredMinor: ['Chongyun'] })).toEqual(['chongyun', 'diluc', 'diona', 'jean', 'noelle', 'the bell', 'vesna', ...low].sort())
    expect(valid({ type: 'weapon', featured: ['Beyond the Chrysalis'], featuredMinor: ['Favonius Lance'] })).toEqual(['beyond the chrysalis', 'diona', 'favonius lance', 'noelle', 'skyward harp', 'the bell', ...low].sort())
  })

  it('newcomers and past limiteds from the day they joined; standard goes by today', () => {
    expect(valid({ startDate: '2026-10-14' })).toEqual(expect.arrayContaining(['faruzan', 'odette']))
    const standard = valid({ type: 'standard' })
    expect(standard).toEqual(expect.arrayContaining(['faruzan', 'chongyun', 'diluc', 'skyward harp']))
    expect(standard).not.toContain('odette')
  })

  it('Endfield: a loss can go to the operators of the two banners before, not on a rerun', () => {
    const banner = (type: string, start: string, name: string): PullData['banners'][number] => [type, start, '', [name], [], '']
    const d: PullData = {
      banners: [banner('character', '2026-01-01', 'A'), banner('character', '2026-02-01', 'B'), banner('character', '2026-03-01', 'C'), banner('character', '2026-04-01', 'D'), banner('weapon', '2026-04-01', 'Sword')],
      items: { character: { 6: ['A', 'B', 'C', 'D', 'Std'], 5: ['Five'], 4: ['Four'] }, weapon: { 6: ['Sword', 'Axe', 'Bow'], 5: ['Knife'] } },
      standard: { character: ['Std'], weapon: [] },
      filler: {},
    }
    const names = (type: string, featured: string) => [...validItems(E, d, run({ id: 'e', name: featured, type, featured: [featured], startDate: '2026-04-01' }), '2026-04-02')!].sort()
    expect(names('character', 'D')).toEqual(['b', 'c', 'd', 'five', 'four', 'std'])
    expect(names('rerun', 'A')).toEqual(['a', 'five', 'four', 'std'])
    expect(names('weapon', 'Sword')).toEqual(['axe', 'bow', 'knife', 'sword'])
  })

  it('search and recent picks keep to it when asked', () => {
    const r = run({ id: 'r', name: 'Vesna', startDate: '2026-09-23', featured: ['Vesna'], featuredMinor: ['Diona'] })
    const ok = validItems(G, list, r, '2026-12-01')
    expect(searchItems(list, 'fa', undefined, undefined, ok)).toEqual([])
    expect(searchItems(list, 'be', undefined, undefined, ok).map((i) => i.name)).toEqual(['The Bell'])
    const hist = [pull('x', 1, 'Favonius Lance', 4, { kind: 'weapon' }), pull('x', 2, 'Noelle', 4)]
    expect(quickPicks(G, list, { ...r, featuredMinor: [] }, hist, ok).map((i) => i.name)).toEqual(['Vesna', 'Noelle', 'Diluc', 'Jean'])
  })

  it("isn't known without any pool", () => {
    expect(validItems(G, { ...list, standard: {} }, run({ id: 'r', name: 'r', startDate: '2026-09-23' }), '2026-12-01')).toBeNull()
  })
})

describe('filler for unlogged pulls', () => {
  it('fills only the counted pulls nobody logged, the same way every time', () => {
    const r = run({ id: 'r', name: 'Vesna', startDate: '2026-09-23', pulls: 10 })
    const logged = [pull('r', 3, 'Diona', 4), pull('r', 7, 'Vesna', 5)]
    const f = fillerPulls(G, data, r, logged)
    expect(f.map((p) => p.n)).toEqual([1, 2, 4, 5, 6, 8, 9, 10])
    expect(f.every((p) => p.rarity === 3 && p.kind === 'weapon' && ['Cool Steel', 'Slingshot'].includes(p.name))).toBe(true)
    expect(fillerPulls(G, data, r, logged)).toEqual(f)
    // They don't change pity or outcomes.
    const rows = pullRows(G, [r], [...logged, ...f])
    expect(rows.find((x) => x.pull.name === 'Vesna')!.pity).toBe(7)
  })

  it('Endfield operator banners fill with 4★ operators', () => {
    const efData: PullData = { ...data, filler: { character: ['Akekuri'], weapon: ['Quencher'] } }
    const r = run({ id: 'e', gameId: 'endfield', name: 'Gilberta', startDate: '2026-01-01', pulls: 2 })
    expect(fillerPulls(E, efData, r, []).map((p) => [p.name, p.rarity])).toEqual([
      ['Akekuri', 4],
      ['Akekuri', 4],
    ])
  })
})

describe('standard banner pulls in the dupe chain', () => {
  it('count in date order between the limited runs', () => {
    const a = run({ id: 'a', name: 'Odette', startDate: '2026-08-12' })
    const b = run({ id: 'b', name: 'Vesna', startDate: '2026-09-23' })
    const std = run({ id: 's', name: 'Standard Wish', type: 'standard', startDate: '2026-01-05' })
    const ps = [
      pull('a', 5, 'Favonius Lance', 4, { kind: 'weapon' }),
      pull('s', 3, 'Favonius Lance', 4, { kind: 'weapon', date: '2026-09-01' }),
      pull('b', 2, 'Favonius Lance', 4, { kind: 'weapon', date: '2026-09-25' }),
    ]
    const rows = pullRows(G, [a, b, std], ps)
    const tag = (id: string) => rows.find((r) => r.pull.id === id)!.dupe.label
    expect([tag(ps[0].id), tag(ps[1].id), tag(ps[2].id)]).toEqual(['New', 'R2', 'R3'])
  })
})

describe('realistic filler', () => {
  const big: PullData = {
    ...data,
    items: {
      character: { 5: ['Vesna', 'Diluc'], 4: ['Diona', 'Faruzan', 'Chongyun', 'Noelle', 'Bennett', 'Xingqiu', 'Sucrose'] },
      weapon: { 4: ['The Bell', 'Rust', 'Sacrificial Sword'], 3: ['Cool Steel', 'Slingshot'] },
    },
  }
  const maxed = new Set(['diona', 'noelle', 'bennett', 'xingqiu', 'sucrose', 'the bell', 'rust'])
  const vesna = (pulls: number) => run({ id: `v${pulls}`, name: 'Vesna', startDate: '2026-09-23', featured: ['Vesna'], featuredMinor: ['Diona', 'Faruzan', 'Chongyun'], pulls })

  /** Longest stretch without a 4★ or better, logged and made-up together. */
  const longestGap = (r: Banner, logged: Pull[], f: Pull[]) => {
    const at = [0, ...[...logged, ...f].filter((p) => p.rarity >= 4).map((p) => p.n).sort((x, y) => x - y), r.pulls + 1]
    return Math.max(...at.slice(1).map((n, i) => n - at[i]))
  }
  const fours = (f: Pull[]) => f.filter((p) => p.rarity === 4)

  it('makes up no 4★ when the logged ones already fit "one every 10"', () => {
    const r = vesna(40)
    // A first 4★ at 10 is fine, 10 apart is fine, and so are 9 pulls after the last one.
    const logged = [10, 20, 30, 31].map((n) => pull(r.id, n, 'Noelle', 4))
    const f = fillerPulls(G, big, r, logged, maxed)
    expect(f.length).toBe(36)
    expect(fours(f)).toEqual([])
  })

  it('a 5★ that pushes the sure 4★ back is not a broken rule', () => {
    const r = vesna(22)
    const logged = [pull(r.id, 1, 'Noelle', 4), pull(r.id, 11, 'Vesna', 5), pull(r.id, 12, 'Noelle', 4), pull(r.id, 22, 'Diluc', 5)]
    expect(missingMids(G, r, logged)).toEqual([])
  })

  it('closes a gap that breaks the rule with as few 4★s as possible', () => {
    const r = vesna(60)
    const logged = [pull(r.id, 5, 'Noelle', 4), pull(r.id, 16, 'Noelle', 4), pull(r.id, 41, 'Vesna', 5), pull(r.id, 51, 'Noelle', 4)]
    const at = missingMids(G, r, logged)
    // 5→16 is one too long: 1 needed. 16→41 is 25: 2 needed. The rest fits.
    expect(at.length).toBe(3)
    expect(at[0]).toBeGreaterThan(5)
    expect(at[0]).toBeLessThan(16)
    const f = fillerPulls(G, big, r, logged, maxed)
    expect(fours(f).map((p) => p.n)).toEqual(at)
    expect(longestGap(r, logged, f)).toBeLessThanOrEqual(10)
    expect(fillerPulls(G, big, r, logged, maxed)).toEqual(f)
  })

  it('with nothing logged: the fewest the rule allows, half of them the featured ones, for any length', () => {
    for (let n = 0; n <= 95; n++) {
      const r = vesna(n)
      const f = fillerPulls(G, big, r, [], maxed)
      expect(fours(f).length).toBe(Math.floor(n / 10))
      expect(longestGap(r, [], f)).toBeLessThanOrEqual(10)
    }
    const f = fours(fillerPulls(G, big, vesna(20000), [], maxed))
    // Only Diona is featured and maxed, so the featured share all goes to her.
    const diona = f.filter((p) => p.name === 'Diona').length / f.length
    expect(diona).toBeGreaterThan(0.44)
    expect(diona).toBeLessThan(0.56)
    expect(f.some((p) => ['Faruzan', 'Chongyun', 'Sacrificial Sword'].includes(p.name))).toBe(false)
  })

  it('never overwrites logged 3★s, even when the log itself breaks the rule', () => {
    const r = vesna(12)
    const threes = (ns: number[]) => ns.map((n) => pull(r.id, n, 'Cool Steel', 3, { kind: 'weapon' }))
    expect(missingMids(G, r, threes([1, 2, 3, 4, 6, 7, 8, 9, 10]))).toEqual([5])
    expect(missingMids(G, r, threes([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toEqual([])
  })

  it('only uses 4★s the banner can give: in the random pool by then, or its own rate-ups', () => {
    const pooled: PullData = { ...big, midPool: { '': ['Noelle', 'Bennett', 'The Bell'], '2026-10-01': ['Xingqiu'] }, midStandard: ['Sucrose'] }
    const names = (r: Banner) => fillerPools(G, pooled, r, maxed).offRate.map((i) => i.name)
    expect(names(vesna(10))).toEqual(['Noelle', 'Bennett', 'The Bell'])
    expect(names({ ...vesna(10), startDate: '2026-10-01' })).toContain('Xingqiu')
    expect(names(run({ id: 's', name: 'Standard Wish', type: 'standard', startDate: '2026-09-23' }))).toContain('Sucrose')
    expect(fillerPools(G, pooled, vesna(10), maxed).featured.map((i) => i.name)).toEqual(['Diona']) // not in the pool, but rated up
    const used = new Set(fours(fillerPulls(G, pooled, vesna(2000), [], maxed)).map((p) => p.name))
    expect([...used].sort()).toEqual(['Bennett', 'Diona', 'Noelle', 'The Bell'])
    // The dialog offers the pool and the rate-ups of the user's banners, except items whose copies are tracked.
    expect(maxedChoices(G, pooled, [vesna(10)], new Set(['the bell'])).map((i) => i.name).sort()).toEqual(['Bennett', 'Chongyun', 'Diona', 'Faruzan', 'Noelle', 'Sucrose', 'Xingqiu'])
  })

  it('asks about maxed units only when a 4★ has to be made up', () => {
    const r = vesna(20)
    const fits = [pull(r.id, 9, 'Noelle', 4), pull(r.id, 19, 'Noelle', 4)]
    expect(fillerNeeds(G, big, [r], fits, new Set())).toEqual({ featured: [], have: null })
    const needs = fillerNeeds(G, big, [r], [], new Set(['diona']), new Set(['faruzan']))
    expect(needs.featured.map((i) => i.name)).toEqual(['Chongyun']) // Faruzan is settled: nothing to ask
    expect(needs.have).toBe(0)
    // Enough maxed ones: an unconfirmed featured unit alone doesn't count as running short.
    expect(fillerNeeds(G, big, [r], [], maxed)).toMatchObject({ have: null })
  })

  it('lists the featured units not confirmed maxed, and the units that could be confirmed', () => {
    const p = fillerPools(G, big, vesna(10), maxed)
    expect(p.unconfirmed.map((i) => i.name)).toEqual(['Faruzan', 'Chongyun'])
    expect(p.featured.map((i) => i.name)).toEqual(['Diona'])
    expect(p.offRate.map((i) => i.name).sort()).toEqual(['Bennett', 'Noelle', 'Rust', 'Sucrose', 'The Bell', 'Xingqiu'])
    expect(p.candidates.map((i) => i.name)).toEqual(['Sacrificial Sword'])
  })
})

describe('maxed units', () => {
  it('maxed by the history (C6, R5), or confirmed; never an item whose copies are tracked', () => {
    const r = run({ id: 'm', name: 'X', startDate: '2026-01-01', pulls: 10 })
    const ps = [
      pull('m', 1, 'Noelle', 4, { dupe: 6 }),
      pull('m', 2, 'Diona', 4, { dupe: 5 }),
      pull('m', 3, 'Favonius Lance', 4, { kind: 'weapon', dupe: 5 }),
      pull('m', 4, 'The Bell', 4, { kind: 'weapon', dupe: 5 }),
    ]
    const rows = pullRows(G, [r], ps)
    expect([...maxedNames(G, rows, copyNames(G), ['Rust'])].sort()).toEqual(['noelle', 'rust', 'the bell'])
  })
})

describe('saved banners after a built-in list was corrected', () => {
  const wrong = run({ id: 'w1', type: 'weapon', name: 'Beyond the Chrysalis', startDate: '2026-09-23', featured: ['Beyond the Chrysalis'], featuredMinor: ['Hymn of the Maelstrom'], pulls: 50 })
  const next = run({ id: 'w2', type: 'weapon', name: 'Later', startDate: '2026-11-01', featured: ['Later'], startPity: 10, startGuaranteed: true })
  const hymn = pull('w1', 40, 'Hymn of the Maelstrom', 5, { kind: 'weapon' })

  it('fixes the lists and name, and the guarantee that came from the wrong loss', () => {
    const out = correctedRuns(G, data, [wrong, next], [hymn])
    expect(out.map((r) => [r.id, r.name, r.featured, r.featuredMinor, r.startGuaranteed])).toEqual([
      ['w1', 'Beyond the Chrysalis & Hymn of the Maelstrom', ['Beyond the Chrysalis', 'Hymn of the Maelstrom'], ['Favonius Lance', 'The Bell'], false],
      ['w2', 'Later', ['Later'], [], false],
    ])
    expect(pullRows(G, out, [hymn])[0].outcome).toBe('win')
    expect(correctedRuns(G, data, out, [hymn])).toEqual([]) // nothing left to do
  })

  it('leaves right banners, unknown banners, own names and own guarantees alone', () => {
    const right = run({ id: 'v', name: 'Vesna', startDate: '2026-09-23', featured: ['Vesna'], featuredMinor: ['Chongyun', 'Diona', 'Faruzan'] })
    const unknown = run({ id: 'x', name: 'Someone', startDate: '2026-09-23', featured: ['Someone'] })
    expect(correctedRuns(G, data, [right, unknown], [])).toEqual([])
    const out = correctedRuns(G, data, [{ ...wrong, name: 'My banner' }, { ...next, startGuaranteed: false }], [hymn])
    expect(out.map((r) => [r.id, r.name])).toEqual([['w1', 'My banner']])
  })
})

describe('date of a pull logged now', () => {
  const vesna = run({ id: 'v', name: 'Vesna', startDate: '2026-09-23', featured: ['Vesna'] })
  it("is today while the banner runs, and never today's date once it's over", () => {
    expect(pullDate(G, data, vesna, [], 5, '2026-10-01')).toBe('2026-10-01')
    expect(pullDate(G, data, vesna, [], 5, '2026-12-01')).toBeUndefined()
    const earlier = [pull('v', 3, 'Diona', 4, { date: '2026-10-02' }), pull('v', 9, 'Diona', 4, { date: '2026-10-05' })]
    expect(pullDate(G, data, vesna, earlier, 5, '2026-12-01')).toBe('2026-10-02')
    // Standard banners and ones not in the list: no end known.
    expect(pullDate(G, data, run({ id: 's', name: 'Standard Wish', type: 'standard', startDate: '2026-01-01' }), [], 5, '2026-12-01')).toBe('2026-12-01')
    expect(pullDate(G, null, vesna, [], 5, '2026-12-01')).toBe('2026-12-01')
  })
})
