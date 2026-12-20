import { describe, expect, it } from 'vitest'
import { endfield } from '../games/endfield'
import { genshin } from '../games/genshin'
import { hi3 } from '../games/hi3'
import { zzz } from '../games/zzz'
import type { Banner, Pull } from '../db/types'
import { bannerStats, copyNames, currentPity, dupeTags, impossiblePity, joinCopies, knownLevels, laterStartFixes, pullLabel, pullNumber, pullRows, pullVisible, splitCopies, startFor, type PullFilters } from './pulls'

const G = genshin.pulls!
const Z = zzz.pulls!
const E = endfield.pulls!

let seq = 0
function run(over: Partial<Banner> & Pick<Banner, 'id' | 'name' | 'startDate'>): Banner {
  return { gameId: 'genshin', type: 'character', featured: [], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: '', updatedAt: '', ...over }
}
function pull(bannerId: string, n: number, name: string, rarity: number, over: Partial<Pull> = {}): Pull {
  seq++
  return { id: `p${seq}`, gameId: 'genshin', bannerId, n, name, rarity, kind: 'character', createdAt: String(seq).padStart(4, '0'), ...over }
}

describe('dupe tags', () => {
  it('counts copies on from the first one, and from a level set by hand', () => {
    const ps = [
      pull('a', 1, 'Noelle', 4),
      pull('a', 2, 'Noelle', 4),
      pull('a', 3, 'Rosaria', 4, { dupe: 6 }), // user knows Rosaria was already C6
      pull('a', 4, 'Rosaria', 4),
      pull('a', 5, 'The Bell', 4, { kind: 'weapon' }),
      pull('a', 6, 'The Bell', 4, { kind: 'weapon' }),
    ]
    const t = dupeTags(G, ps)
    expect(ps.map((p) => t.get(p.id)!.label)).toEqual(['New', 'C1', 'C6', 'C6+', 'New', 'R2'])
    expect(t.get(ps[3].id)!.pastMax).toBe(true)
  })

  it('Favonius weapons keep counting copies past R5 (x7 + R2); other weapons stop at R5+; each item can be switched', () => {
    const lance = (n: number, over: Partial<Pull> = {}) => pull('a', n, 'Favonius Lance', 4, { kind: 'weapon', ...over })
    const ps = [lance(1, { dupe: 5 }), lance(2), lance(3, { dupe: joinCopies(G.kinds.weapon!.dupe, 7, 2) }), lance(4)]
    const t = dupeTags(G, ps)
    expect(ps.map((p) => [t.get(p.id)!.copy, t.get(p.id)!.label])).toEqual([
      [null, 'R5'],
      [2, 'R1'],
      [7, 'R2'],
      [7, 'R3'],
    ])
    expect(t.get(ps[1].id)!.pastMax).toBe(false)
    expect(splitCopies(G.kinds.weapon!.dupe, 32)).toEqual({ copy: 7, level: 2 })
    // The Bell isn't tracked by default: past R5 it's a maxed dupe.
    const bell = [pull('a', 5, 'The Bell', 4, { kind: 'weapon', dupe: 5 }), pull('a', 6, 'The Bell', 4, { kind: 'weapon' })]
    const tb = dupeTags(G, bell)
    expect(tb.get(bell[1].id)).toMatchObject({ copy: null, label: 'R5+', pastMax: true })
    // Switched by the user: The Bell on, Favonius Lance off.
    const switched = copyNames(G, { 'the bell': true, 'favonius lance': false })
    expect(dupeTags(G, bell, switched).get(bell[1].id)).toMatchObject({ copy: 2, label: 'R1', pastMax: false })
    expect(dupeTags(G, ps, switched).get(ps[2].id)).toMatchObject({ copy: null, label: 'R5+' })
  })

  it('"not new, level unknown" hides the tag until a level is set', () => {
    const ps = [pull('a', 1, 'Bennett', 4, { dupe: 'unknown' }), pull('a', 2, 'Bennett', 4), pull('a', 3, 'Bennett', 4, { dupe: 4 }), pull('a', 4, 'Bennett', 4)]
    const t = dupeTags(G, ps)
    expect(ps.map((p) => t.get(p.id)!.label)).toEqual([null, null, 'C4', 'C5'])
  })

  it('uses each game\'s letters (ZZZ: M for agents, W for W-Engines)', () => {
    const ps = [pull('a', 1, 'Piper', 3, { dupe: 2 }), pull('a', 2, 'Piper', 3), pull('a', 3, 'The Vault', 3, { kind: 'weapon', dupe: 4 }), pull('a', 4, 'The Vault', 3, { kind: 'weapon' })]
    const t = dupeTags(Z, ps)
    expect(ps.map((p) => t.get(p.id)!.label)).toEqual(['M2', 'M3', 'W4', 'W5'])
  })
})

describe('pity and outcomes', () => {
  it('ZZZ Zhu Yuan banner: lost at 74, guaranteed Zhu Yuan at pull 154 = 80 pity', () => {
    const r = run({ id: 'zy', name: 'Zhu Yuan', startDate: '2024-08-14', featured: ['Zhu Yuan'], featuredMinor: ['Nicole', 'Ben'], pulls: 154 })
    const ps = [pull('zy', 10, 'Ben', 3, { dupe: 1 }), pull('zy', 74, 'Nekomiya Mana', 4), pull('zy', 154, 'Zhu Yuan', 4)]
    const rows = pullRows(Z, [r], ps)
    expect(rows.map((x) => [x.pity, x.outcome])).toEqual([
      [null, null],
      [74, 'lost'],
      [80, 'guaranteed'],
    ])
    expect(rows[0].featuredMinor).toBe(true)
    expect(currentPity(Z, [r], ps).get('character')).toEqual({ pity: 0, guaranteed: false })
  })

  it('Genshin Furina banner: 4 pity carried in and guaranteed, Furina at pull 78 = 82 pity; 6 pity left over', () => {
    const r = run({ id: 'fu', name: 'Furina', startDate: '2024-03-13', featured: ['Furina'], startPity: 4, startGuaranteed: true, pulls: 84 })
    const ps = [pull('fu', 78, 'Furina', 5, { dupe: 1 })]
    const rows = pullRows(G, [r], ps)
    expect(rows[0]).toMatchObject({ pity: 82, outcome: 'guaranteed' })
    expect(startFor(G, 'character', [r], ps)).toEqual({ pity: 6, guaranteed: false })
    // The weapon banner has its own pity.
    expect(startFor(G, 'weapon', [r], ps)).toEqual({ pity: 0, guaranteed: false })
  })

  it('Endfield Gilberta banner: losses to standard 6★s, then Gilberta by the 120 spark (56 pity)', () => {
    const r = run({ id: 'gi', gameId: 'endfield', name: 'Gilberta', startDate: '2026-02-01', featured: ['Gilberta'], pulls: 120 })
    const ps = [pull('gi', 26, 'Last Rite', 6), pull('gi', 64, 'Ardelia', 6, { dupe: 1 }), pull('gi', 76, 'Avywenna', 5), pull('gi', 120, 'Gilberta', 6)]
    const rows = pullRows(E, [r], ps).filter((x) => x.top)
    expect(rows.map((x) => [x.pity, x.outcome])).toEqual([
      [26, 'lost'],
      [38, 'lost'],
      [56, 'spark'],
    ])
  })

  it('Endfield weapons: a non-featured 6★ is a plain 25/75 loss', () => {
    const r = run({ id: 'w', gameId: 'endfield', type: 'weapon', name: 'Delivery Guaranteed', startDate: '2026-02-07', featured: ['Delivery Guaranteed'], pulls: 80 })
    const rows = pullRows(E, [r], [pull('w', 39, 'White Night Nova', 6, { kind: 'weapon' }), pull('w', 80, 'Delivery Guaranteed', 6, { kind: 'weapon' })])
    expect(rows.map((x) => [x.pity, x.outcome])).toEqual([
      [39, 'lost'],
      [41, 'spark'],
    ])
  })

  it('Endfield: a loss to a past limited is its own kind of loss; free pulls don\'t touch pity', () => {
    const r = run({ id: 'ro', gameId: 'endfield', name: 'Rossi', startDate: '2026-05-01', featured: ['Rossi'], pulls: 60 })
    const ps = [pull('ro', 0, 'Gilberta', 6, { free: true }), pull('ro', 20, 'Yvonne', 6), pull('ro', 51, 'Rossi', 6)]
    const rows = pullRows(E, [r], ps)
    expect(rows.map((x) => [x.pity, x.outcome])).toEqual([
      [null, 'lostLimited'],
      [20, 'lostLimited'],
      [31, 'win'],
    ])
    const stats = bannerStats(E, [r], rows).find((s) => s.type === 'character')!
    expect(stats).toMatchObject({ pulls: 60, top: 3, featured: 1, wins: 1, guaranteed: 0, losses: 2, lostLimited: 2, rateUpTries: 3, avgPity: 25.5 })
  })

  it('dupe chain runs across banners in date order', () => {
    const a = run({ id: 'a', name: 'A', startDate: '2024-01-01', pulls: 10 })
    const b = run({ id: 'b', name: 'B', startDate: '2024-02-01', pulls: 10 })
    const rows = pullRows(G, [b, a], [pull('b', 3, 'Xingqiu', 4), pull('a', 5, 'Xingqiu', 4)])
    expect(rows.map((x) => [x.run.id, x.dupe.label])).toEqual([
      ['a', 'New'],
      ['b', 'C1'],
    ])
  })
})

describe('dupe chain on the same day', () => {
  const day = '2026-05-10'
  const weapon = run({ id: 'w', name: 'Weapon', type: 'weapon', startDate: '2026-05-01', createdAt: 'b' })
  const character = run({ id: 'c', name: 'Character', startDate: '2026-05-01', createdAt: 'a' }) // added first
  const bell = (bannerId: string, n: number, at: string, over: Partial<Pull> = {}) => pull(bannerId, n, 'The Bell', 4, { kind: 'weapon', date: day, createdAt: at, ...over })
  const labels = (ps: Pull[]) => {
    const rows = pullRows(G, [character, weapon], ps)
    return ps.map((p) => rows.find((r) => r.pull.id === p.id)!.dupe.label)
  }

  it('counts by when pulls were logged, not by which banner was added first', () => {
    expect(labels([bell('w', 3, '10:00', { dupe: 6 }), bell('c', 8, '10:05')])).toEqual(['R5+', 'R5+'])
    expect(labels([bell('w', 3, '10:00'), bell('c', 8, '10:05'), bell('w', 4, '10:10')])).toEqual(['New', 'R2', 'R3'])
  })

  it('keeps pull order within a banner when slots were filled out of order', () => {
    // Pull 3 was filled in after pull 9, and after the other banner's copy.
    expect(labels([bell('w', 3, '10:20'), bell('w', 9, '10:00'), bell('c', 1, '10:10')])).toEqual(['New', 'R2', 'R3'])
  })

  it('a pull without a date counts from its banner start; a level set by hand leaves earlier copies alone', () => {
    expect(labels([bell('w', 3, '10:00'), bell('c', 8, '11:00', { date: undefined })])).toEqual(['R2', 'New'])
    expect(labels([bell('c', 1, '10:00'), bell('w', 3, '10:05', { dupe: 5 }), bell('c', 2, '10:10')])).toEqual(['New', 'R5', 'R5+'])
  })
})

describe('pull numbers', () => {
  const numbers = (cfg: typeof G, r: Banner, ps: Pull[]) => pullRows(cfg, [r], ps).map((x) => x.number)

  it('count pity: from the pity carried in, and from 1 again after a 5★', () => {
    const r = run({ id: 'a', name: 'A', startDate: '2026-01-01', startPity: 20, pulls: 40 })
    const ps = [pull('a', 5, 'Noelle', 4), pull('a', 30, 'Diluc', 5), pull('a', 31, 'Mika', 4), pull('a', 40, 'Mika', 4)]
    expect(numbers(G, r, ps)).toEqual([25, 50, 1, 10])
    const rows = pullRows(G, [r], ps)
    expect(rows[0].pull.n).toBe(5) // the stored number stays the place on the banner
    expect(pullLabel(G, rows[0])).toBe('pity 25')
    // Pulls nobody logged get the same numbers.
    expect([1, 29, 30, 32].map((n) => pullNumber(G, r, rows, n))).toEqual([21, 49, 50, 2])
  })

  it('Endfield counts pulls on the banner; free pulls have no number', () => {
    const r = run({ id: 'e', gameId: 'endfield', name: 'E', startDate: '2026-01-01', startPity: 20, pulls: 60 })
    const ps = [pull('e', 30, 'Ember', 6), pull('e', 30, 'Perlica', 5, { free: true }), pull('e', 41, 'Perlica', 5)]
    const rows = pullRows(E, [r], ps)
    expect([rows[0].number, rows[2].number]).toEqual([30, 41])
    expect(rows.map((x) => pullLabel(E, x))).toEqual(['pull 30', 'free pull', 'pull 41'])
    expect(pullNumber(E, r, rows, 45)).toBe(45)
  })
})

describe('impossible pity', () => {
  const r = (over: Partial<Banner>) => run({ id: 'i', name: 'I', startDate: '2026-01-01', ...over })
  it('is fine up to the hard pity, and reported past it', () => {
    expect(impossiblePity(G, r({ startPity: 10, pulls: 80 }), [pull('i', 80, 'Diluc', 5)])).toEqual([])
    const late = pull('i', 81, 'Diluc', 5)
    expect(impossiblePity(G, r({ startPity: 10, pulls: 81 }), [late])).toEqual([{ pull: late, pity: 91 }])
  })
  it('also when the banner ends past it with no 5★ logged; not for a banner nothing was pulled on', () => {
    expect(impossiblePity(G, r({ startPity: 9, pulls: 80 }), [])).toEqual([])
    expect(impossiblePity(G, r({ startPity: 10, pulls: 80 }), [])).toEqual([{ pull: null, pity: 90 }])
    expect(impossiblePity(G, r({ startPity: 90, pulls: 0 }), [])).toEqual([])
    expect(impossiblePity(G, r({ type: 'weapon', pulls: 100 }), [pull('i', 81, 'X', 5)])).toMatchObject([{ pity: 81 }])
  })
})

describe('known levels', () => {
  it('gives the level of the latest copy, across banners; not once it is marked unknown', () => {
    const a = run({ id: 'a', name: 'A', startDate: '2026-01-01' })
    const b = run({ id: 'b', name: 'B', startDate: '2026-02-01' })
    const ps = [
      pull('b', 4, 'Noelle', 4),
      pull('a', 2, 'Noelle', 4, { dupe: 2 }),
      pull('a', 3, 'Diona', 4),
      pull('a', 5, 'Mika', 4, { dupe: 3 }),
      pull('b', 6, 'Mika', 4, { dupe: 'unknown' }),
    ]
    expect([...knownLevels(pullRows(G, [b, a], ps))].sort()).toEqual([
      ['diona', 0],
      ['noelle', 3],
    ])
  })
})

describe('filters', () => {
  const r = run({ id: 'f', name: 'Furina', startDate: '2024-03-13', featured: ['Furina'], pulls: 100 })
  const rows = pullRows(G, [r], [
    pull('f', 1, 'Slingshot', 3, { kind: 'weapon' }),
    pull('f', 2, 'Eye of Perception', 4, { kind: 'weapon' }),
    pull('f', 3, 'Noelle', 4, { dupe: 6 }),
    pull('f', 4, 'Noelle', 4),
    pull('f', 80, 'Furina', 5),
  ])
  const base: PullFilters = { minRarity: 4, hiddenNames: [], hidePastMax: false, search: '' }
  const shown = (f: Partial<PullFilters>) => rows.filter((x) => pullVisible(x, { ...base, ...f })).map((x) => x.pull.n)

  it('hides low rarity, hidden names and maxed dupes; never the top rarity', () => {
    expect(shown({})).toEqual([2, 3, 4, 80])
    expect(shown({ hiddenNames: ['eye of perception', 'Furina'] })).toEqual([3, 4, 80])
    expect(shown({ hidePastMax: true })).toEqual([2, 3, 80])
    expect(shown({ minRarity: 3 })).toEqual([1, 2, 3, 4, 80])
  })

  it('searches names, banner names and tags', () => {
    expect(shown({ search: 'noel' })).toEqual([3, 4])
    expect(shown({ search: 'c6+' })).toEqual([4])
    expect(shown({ search: 'furina' })).toEqual([2, 3, 4, 80])
  })
})

describe('later banners after a change to an older one', () => {
  it('lists the later runs of the same pity group whose start no longer matches, carrying the change along', () => {
    // Genshin character runs: a (50 pulls, nothing logged), b (30 pulls, 5★ at 10), c (20 pulls, nothing logged).
    const a = run({ id: 'a', name: 'A', startDate: '2026-01-01', featured: ['A'], pulls: 50 })
    const b = run({ id: 'b', name: 'B', startDate: '2026-02-01', featured: ['B'], pulls: 30, startPity: 50 })
    const c = run({ id: 'c', name: 'C', startDate: '2026-03-01', featured: ['C'], pulls: 20, startPity: 20 })
    const w = run({ id: 'w', name: 'W', startDate: '2026-02-01', type: 'weapon', featured: ['W'], pulls: 10, startPity: 3 })
    const runs = [a, b, c, w]
    expect(laterStartFixes(G, runs, [pull('b', 10, 'B', 5)], 'a')).toEqual([])
    // Back-filled: a 5★ lost at pull 45 of A → B starts at 5 pity, guaranteed. B's own 5★ then is at
    // 15 pity and guaranteed, so C's start (20) is unchanged.
    const ps = [pull('a', 45, 'Diluc', 5), pull('b', 10, 'B', 5)]
    expect(laterStartFixes(G, runs, ps, 'a').map((f) => [f.run.id, f.startPity, f.startGuaranteed])).toEqual([['b', 5, true]])
    // A start the user set differently further on (D) isn't touched once the chain lines up at C.
    const d = run({ id: 'd', name: 'D', startDate: '2026-04-01', featured: ['D'], startPity: 7 })
    expect(laterStartFixes(G, [...runs, d], ps, 'a').map((f) => f.run.id)).toEqual(['b'])
    // No 5★ on B: the change carries on to C.
    const ps2 = [pull('a', 45, 'Diluc', 5)]
    expect(laterStartFixes(G, runs, ps2, 'a').map((f) => [f.run.id, f.startPity, f.startGuaranteed])).toEqual([
      ['b', 5, true],
      ['c', 35, true],
    ])
  })

  it("Endfield's Arsenal pity doesn't carry: later runs start at 0", () => {
    const x = run({ id: 'x', gameId: 'endfield', name: 'X', type: 'weapon', startDate: '2026-01-01', featured: ['X'], pulls: 30 })
    const y = run({ id: 'y', gameId: 'endfield', name: 'Y', type: 'weapon', startDate: '2026-02-01', featured: ['Y'], pulls: 10, startPity: 30 })
    expect(laterStartFixes(E, [x, y], [], 'x').map((f) => [f.run.id, f.startPity])).toEqual([['y', 0]])
  })
})

describe('HI3', () => {
  const H = hi3.pulls!
  const hrun = (over: Partial<Banner> & Pick<Banner, 'id' | 'name' | 'startDate'>) => run({ gameId: 'hi3', ...over })
  const hpull = (bannerId: string, n: number, name: string, rarity: number, over: Partial<Pull> = {}) => pull(bannerId, n, name, rarity, { gameId: 'hi3', ...over })

  it('AstralOps rank S, SS, SSS; equipment copies are just "dupe"; battlesuits S0 to S3', () => {
    const ps = [
      hpull('a', 10, 'Songque', 5, { kind: 'astralop', dupe: 0 }),
      hpull('a', 48, 'Songque', 5, { kind: 'astralop' }),
      hpull('a', 60, 'Songque', 5, { kind: 'astralop' }),
      hpull('a', 61, 'Songque', 5, { kind: 'astralop' }),
      hpull('b', 40, 'Key of Anonymity', 5, { kind: 'weapon' }),
      hpull('b', 57, 'Key of Anonymity', 5, { kind: 'weapon' }),
      hpull('b', 67, 'Key of Anonymity', 5, { kind: 'weapon' }),
      hpull('c', 47, 'Herrscher of Time', 5),
      hpull('c', 127, 'Herrscher of Time', 5),
    ]
    const t = dupeTags(H, ps)
    expect(ps.map((p) => t.get(p.id)!.label)).toEqual(['S', 'SS', 'SSS', 'SSS+', 'New', 'dupe', 'dupe', 'New', 'S1'])
  })

  it("pity counts to the featured weapon only: stigmata and off-rate items of the same rarity don't reset it", () => {
    const r = hrun({ id: 'e', name: 'Equipment', type: 'equipment', startDate: '2024-05-18', featured: ["Pandora's Box 18th"], featuredMinor: ['MEI (M)'], pulls: 67 })
    const ps = [
      hpull('e', 20, 'MEI (M)', 5, { kind: 'weapon' }),
      hpull('e', 33, 'Midnight Eclipse', 4, { kind: 'weapon' }),
      hpull('e', 46, "Pandora's Box 18th", 5, { kind: 'weapon' }),
      hpull('e', 57, "Pandora's Box 18th", 5, { kind: 'weapon' }),
    ]
    const rows = pullRows(H, [r], ps)
    expect(rows.filter((x) => x.top).map((x) => [x.pull.n, x.pity])).toEqual([
      [46, 46],
      [57, 11],
    ])
    expect(currentPity(H, [r], ps).get('equipment')).toMatchObject({ pity: 10 })
    expect(rows.map((x) => x.number)).toEqual([20, 33, 46, 57]) // total pulls, also after the weapon
  })

  it('part 1 equipment: any on-banner item resets the count, within 50', () => {
    const r = hrun({ id: 'f', name: 'Focused', type: 'focused', startDate: '2023-05-18', featured: ['Test Cannon'], pulls: 100 })
    const item = (n: number, name: string, rarity: number) => hpull('f', n, name, rarity, { kind: 'weapon' })
    const ps = [item(10, 'Off (T)', 4), item(20, 'Test Set (M)', 5), item(60, 'Test Cannon', 5), item(65, 'Off (B)', 4), item(100, 'Test Set (M)', 5)]
    const rows = pullRows(H, [r], ps)
    expect(rows.map((x) => x.number)).toEqual([10, 20, 40, 5, 40])
    expect(rows.map((x) => x.pity)).toEqual([null, 20, 40, null, 40])
    expect(impossiblePity(H, r, ps)).toEqual([])
    expect(impossiblePity(H, r, ps.filter((p) => p.n !== 60))).toMatchObject([{ pity: 80 }])
  })
})
