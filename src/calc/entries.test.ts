import { describe, expect, it } from 'vitest'
import type { Banner, Pull } from '../db/types'
import { arknights } from '../games/arknights'
import { endfield } from '../games/endfield'
import { genshin } from '../games/genshin'
import type { PullData } from '../games/pulldata'
import type { PullConfig } from '../games/types'
import { mergeEntries, mergeOffers, splitAround, splitBanners, splitEntry, toJoin } from './entries'
import { bannerStats, currentPity, focusLeft, impossiblePity, laterStartFixes, pullNumber, pullRows, pullsBefore, runEnd, startFor, withStart } from './pulls'
import { correctedRuns, missingMids, newRun, pickUp, runNow, setPity, type BannerChoice } from './session'
import { standing } from './standing'

const G = genshin.pulls!
const A = arknights.pulls!
const E = endfield.pulls!

let seq = 0
const at = () => String(++seq).padStart(4, '0')
function run(id: string, over: Partial<Banner> = {}): Banner {
  return { id, gameId: 'genshin', type: 'character', name: id, startDate: '2026-01-01', featured: [id], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: at(), updatedAt: '', ...over }
}
function pull(bannerId: string, n: number, name: string, rarity: number, over: Partial<Pull> = {}): Pull {
  return { id: `p${++seq}`, gameId: 'genshin', bannerId, n, name, rarity, kind: 'character', createdAt: at(), ...over }
}
const choice = (name: string, over: Partial<BannerChoice> = {}): BannerChoice => ({ type: 'character', name, startDate: '2026-01-01', endDate: '2026-01-20', featured: [name], featuredMinor: [], title: 'Title', ...over })

/** Picks a banner the way the app does and pulls on it. */
function play(cfg: PullConfig, runs: Banner[], pulls: Pull[], b: BannerChoice, count: number, today: string, got: [n: number, name: string, rarity: number][] = []) {
  const p = pickUp(cfg, b, runs, pulls, today)
  let r = p.last
  if (!r || !p.goesOn) {
    r = { ...run(`e${runs.length}`), ...newRun(cfg, b, runs, pulls, today) }
    runs.push(r)
  }
  for (const [n, name, rarity] of got) pulls.push(pull(r.id, r.pulls + n, name, rarity, { date: today }))
  r.pulls += count
  return r
}

describe('going back and forth between banners that share pity', () => {
  it('gives each stretch its own entry, with the pity carried along, also on one day with nothing logged', () => {
    const runs: Banner[] = []
    const a = choice('Vesna')
    const b = choice('Odette')
    play(G, runs, [], a, 10, '2026-01-05')
    play(G, runs, [], a, 10, '2026-01-05') // still the last one pulled on: the same entry
    play(G, runs, [], b, 10, '2026-01-05')
    play(G, runs, [], a, 10, '2026-01-05')
    expect(runs.map((r) => [r.name, r.startPity, r.pulls])).toEqual([
      ['Vesna', 0, 20],
      ['Odette', 20, 10],
      ['Vesna', 30, 10],
    ])
    expect(startFor(G, 'character', runs, [])).toEqual({ pity: 40, guaranteed: false })
    expect(pickUp(G, b, runs, [], '2026-01-06')).toMatchObject({ goesOn: false, pulls: 10, pity: 40 })
    expect(pickUp(G, a, runs, [], '2026-01-06')).toMatchObject({ goesOn: true, pulls: 30, pity: 40 })
  })

  it('carries a lost 50/50 to the other banner and back', () => {
    const runs: Banner[] = []
    const pulls: Pull[] = []
    play(G, runs, pulls, choice('Vesna'), 10, '2026-01-05', [[4, 'Diluc', 5]])
    play(G, runs, pulls, choice('Odette'), 10, '2026-01-05')
    expect(pickUp(G, choice('Vesna'), runs, pulls, '2026-01-05')).toMatchObject({ pity: 16, sure: true })
    const back = play(G, runs, pulls, choice('Vesna'), 10, '2026-01-06', [[9, 'Vesna', 5]])
    const row = pullRows(G, runs, pulls).find((r) => r.run.id === back.id)!
    expect(row).toMatchObject({ pity: 25, outcome: 'guaranteed' })
  })

  it('keeps one entry for other pity, older banners and banners whose pity never carries', () => {
    const runs = [run('Vesna', { pulls: 10 }), run('Sword', { type: 'weapon', pulls: 10 })]
    expect(pickUp(G, choice('Vesna'), runs, [], '2026-01-05').goesOn).toBe(true)
    runs.push(run('Odette', { pulls: 10 }))
    expect(pickUp(G, choice('Vesna'), runs, [], '2026-01-05').goesOn).toBe(false)
    expect(pickUp(G, choice('Vesna'), runs, [], '2026-02-05').goesOn).toBe(true) // over: being filled in
    const limited = [run('X', { type: 'limited', pulls: 10 }), run('Y', { type: 'limited', pulls: 10 })]
    expect(pickUp(A, choice('X', { type: 'limited' }), limited, [], '2026-01-05').goesOn).toBe(true)
  })

  it('an entry from before that was pulled on last still goes on', () => {
    const runs = [run('Vesna', { pulls: 30 }), run('Odette', { pulls: 10 })]
    const pulls = [pull('Vesna', 1, 'Noelle', 4, { date: '2026-01-02' }), pull('Odette', 1, 'Noelle', 4, { date: '2026-01-03' }), pull('Vesna', 30, 'Noelle', 4, { date: '2026-01-04' })]
    expect(pickUp(G, choice('Vesna'), runs, pulls, '2026-01-05').goesOn).toBe(true)
    expect(pickUp(G, choice('Odette'), runs, pulls, '2026-01-05')).toMatchObject({ goesOn: false, pity: 30 })
  })

  it("keeps the rate-ups the player chose", () => {
    const orient = choice('Orienteering', { type: 'orient', featured: ['P', 'Q', 'R', 'S'] })
    const runs = [run('Orienteering', { type: 'orient', featured: ['P', 'Q', 'R'], pulls: 10 }), run('Z', { type: 'event', pulls: 10 })]
    expect(newRun(A, orient, runs, [], '2026-01-05')).toMatchObject({ featured: ['P', 'Q', 'R'], startPity: 10, pulledFrom: '2026-01-05' })
  })
})

describe('what counts per banner adds up over its entries', () => {
  it("Arknights' 150 guarantee, on the pull itself and for the next one", () => {
    const runs = [run('X', { type: 'event', pulls: 100 }), run('Y', { type: 'event', pulls: 10, startPity: 40 })]
    const back = run('X2', { type: 'event', name: 'X', featured: ['X'], pulls: 50, startPity: 10 })
    runs.push(back)
    expect(pullsBefore(A, runs, back)).toBe(100)
    expect(focusLeft(A, back, [], runs)).toBe(0)
    expect(standing(A, A.bannerTypes.find((t) => t.id === 'event')!, runs, [], back)).toMatchObject({ pity: 60, guaranteed: true })
    const pulls = [pull('X2', 51, 'X', 6)]
    back.pulls = 51
    expect(pullRows(A, runs, pulls)[0].outcome).toBe('guaranteed')
    // Got in the first entry: the promise is used up, and Event banners have only one.
    expect(focusLeft(A, back, [pull('X', 5, 'X', 6)], runs)).toBeNull()
  })

  it("Endfield's 120 spark and its pull numbers", () => {
    const runs = [run('X', { pulls: 70 }), run('Y', { pulls: 10 }), run('X2', { name: 'X', featured: ['X'], pulls: 50 })]
    const pulls = [pull('X2', 50, 'X', 6)]
    expect(pullRows(E, runs, pulls)[0]).toMatchObject({ outcome: 'spark', number: 120 })
    expect(pullNumber(E, runs[2], [], 5, runs)).toBe(75)
    const type = E.bannerTypes.find((t) => t.id === 'character')!
    expect(standing(E, type, runs, [], runs[2]).toSpark).toBe(0)
    expect(standing(E, type, runs, [pull('X', 3, 'X', 6)], runs[2]).toSpark).toBeNull()
  })

  it('a rule for only the first ten pulls of a banner, and the number of banners in the stats', () => {
    const runs = [run('X', { type: 'event', pulls: 20 }), run('Y', { type: 'event', pulls: 10 }), run('X2', { type: 'event', name: 'X', featured: ['X'], pulls: 20 })]
    expect(missingMids(A, runs[0], [])).toHaveLength(1)
    expect(missingMids(A, runs[2], [], 20)).toEqual([])
    expect(bannerStats(A, runs, [])[0]).toMatchObject({ runs: 2, pulls: 50 })
  })
})

/** Vesna, Odette, Vesna again, then Aino on the next patch: a 50/50 lost and one won on the way. */
function story() {
  const runs: Banner[] = []
  const pulls: Pull[] = []
  play(G, runs, pulls, choice('Vesna'), 30, '2026-01-05', [[10, 'Diluc', 5], [12, 'Noelle', 4]])
  play(G, runs, pulls, choice('Odette'), 50, '2026-01-05', [[45, 'Odette', 5]])
  play(G, runs, pulls, choice('Vesna'), 40, '2026-01-06', [[3, 'Noelle', 4]])
  play(G, runs, pulls, choice('Aino', { startDate: '2026-01-21', endDate: '2026-02-10' }), 40, '2026-01-22', [[35, 'Aino', 5]])
  return { runs, pulls }
}
const shape = (runs: Banner[], pulls: Pull[]) =>
  Object.fromEntries(pullRows(G, runs, pulls).map((r) => [r.pull.id, [r.pity, r.outcome, r.number, r.dupe.label]]))

describe('merging the entries of a banner', () => {
  const merged = () => {
    const { runs, pulls } = story()
    const [entries] = splitBanners(G, runs)
    const m = mergeEntries(entries, pulls, 'now')
    const others = runs.filter((r) => !entries.includes(r))
    return { runs, pulls, entries, m, after: [m.run, ...others], afterPulls: [...m.pulls, ...pulls.filter((p) => others.some((r) => r.id === p.bannerId))] }
  }

  it('keeps every pull with its pity and result, the pull count, and where things stand', () => {
    const { runs, pulls, entries, m, after, afterPulls } = merged()
    expect(entries.map((e) => e.pulls)).toEqual([30, 40])
    expect(m.run).toMatchObject({ id: entries[0].id, pulls: 70, startPity: 0 })
    expect(m.pulls.map((p) => p.n)).toEqual([10, 12, 33])
    expect(shape(after, afterPulls)).toEqual(shape(runs, pulls))
    expect(runEnd(G, m.run, afterPulls)).toEqual(runEnd(G, entries[1], pulls))
    expect(currentPity(G, after, afterPulls)).toEqual(currentPity(G, runs, pulls))
    expect(impossiblePity(G, m.run, afterPulls)).toEqual([])
  })

  it("doesn't ask to move later banners, until something really changes", () => {
    const { m, after, afterPulls } = merged()
    for (const r of after) expect(laterStartFixes(G, after, afterPulls, r.id)).toEqual([])
    const longer = after.map((r) => (r.name === 'Odette' ? { ...r, pulls: r.pulls + 5 } : r))
    const [fix, next] = laterStartFixes(G, longer, afterPulls, after.find((r) => r.name === 'Odette')!.id)
    expect(fix).toMatchObject({ run: { id: m.run.id }, part: 1, was: { pity: 5 }, startPity: 10 })
    expect(next).toMatchObject({ run: { name: 'Aino' }, was: { pity: 45 }, startPity: 50 })
    expect(withStart(m.run, 1, 10, false).joined![0]).toMatchObject({ after: 30, startPity: 10 })
    expect(withStart(m.run, 1, 10, false).startPity).toBe(0)
  })

  it('can be merged again, and corrected by typing the pity', () => {
    const { m, afterPulls } = merged()
    const third = run('v3', { name: 'Vesna', startPity: 7, pulls: 5 })
    const again = mergeEntries([m.run, third], afterPulls, 'now').run
    expect(again.joined!.map((j) => [j.after, j.startPity])).toEqual([[30, 5], [70, 7]])
    expect(again.pulls).toBe(75)
    expect(runNow(G, again, afterPulls).pity).toBe(12)
    for (const pity of [20, 2]) expect(runNow(G, { ...again, ...setPity(G, again, afterPulls, pity) }, afterPulls).pity).toBe(pity)
  })

  it('can be taken apart again, exactly, with what was pulled since in the last part', () => {
    const { pulls, entries, m } = merged()
    const back = splitEntry(m.run, m.pulls, '')
    expect(back.runs).toEqual(entries.map((e) => ({ ...e, updatedAt: '', note: undefined, pulledFrom: expect.any(String) })).map((e, i) => (i ? e : expect.objectContaining({ id: e.id, pulls: 30 }))))
    expect(back.pulls).toEqual(pulls.filter((p) => entries.some((e) => e.id === p.bannerId)))
    const more = splitEntry({ ...m.run, pulls: 75 }, [...m.pulls, pull(m.run.id, 74, 'Noelle', 4)], '')
    expect(more.runs.map((r) => r.pulls)).toEqual([30, 45])
    expect(more.pulls.at(-1)).toMatchObject({ bannerId: entries[1].id, n: 44 })
  })

  it('pulling more after merging while the banner runs gives the same pity as never merging', () => {
    const b = [choice('Vesna'), choice('Odette')]
    const steps: [number, number, [number, string, number][]][] = [[0, 21, []], [1, 18, [[7, 'Diluc', 5]]], [0, 10, []], [0, 10, []], [1, 10, [[4, 'Odette', 5]]], [0, 30, [[22, 'Vesna', 5]]], [1, 5, []]]
    const apart = { runs: [] as Banner[], pulls: [] as Pull[] }
    let one = { runs: [] as Banner[], pulls: [] as Pull[] }
    for (const [which, count, got] of steps) {
      const today = '2026-01-05'
      expect(pickUp(G, b[which], one.runs, one.pulls, today)).toMatchObject((({ pulls, pity, sure }) => ({ pulls, pity, sure }))(pickUp(G, b[which], apart.runs, apart.pulls, today)))
      play(G, apart.runs, apart.pulls, b[which], count, today, got)
      const r = play(G, one.runs, one.pulls, b[which], count, today, got)
      r.id = r.id.length < 4 ? `${r.id}-${++seq}` : r.id // ids stay unique after merging
      for (const p of one.pulls) if (!one.runs.some((x) => x.id === p.bannerId)) p.bannerId = r.id
      // Vesna is always shown as one entry.
      for (const entries of splitBanners(G, one.runs).filter(([f]) => f.name === 'Vesna')) {
        const m = mergeEntries(entries, one.pulls, '')
        const rest = one.runs.filter((x) => !entries.includes(x))
        one = { runs: [m.run, ...rest], pulls: [...m.pulls, ...one.pulls.filter((p) => rest.some((x) => x.id === p.bannerId))] }
      }
      expect(currentPity(G, one.runs, one.pulls)).toEqual(currentPity(G, apart.runs, apart.pulls))
    }
    const results = (x: typeof one) => pullRows(G, x.runs, x.pulls).map((r) => [r.pull.name, r.pity, r.outcome]).sort()
    expect(results(one)).toEqual(results(apart))
    expect(one.runs.filter((r) => r.name === 'Vesna')).toHaveLength(1)
    expect(one.runs.find((r) => r.name === 'Vesna')!.pulls).toBe(71)
  })

  it('a banner shown as one entry takes in a new one; others are only mentioned where they were pulled on', () => {
    const { m } = merged()
    const [odette, later, sword] = [run('Odette', { pulls: 5 }), run('v3', { name: 'Vesna', pulls: 5 }), run('Sword', { type: 'weapon' })]
    expect(toJoin(G, [m.run, odette, later])).toEqual([[m.run, later]])
    const apart = [run('Vesna', { createdAt: '0' }), odette, later, sword]
    expect(toJoin(G, apart)).toEqual([])
    const mention = (r: Banner, kept: string[] = []) => splitAround(G, apart, r, kept, '2026-01-06').length
    expect([mention(later), mention(odette), mention(sword)]).toEqual([1, 0, 0])
    later.pulledFrom = '2026-01-06' // gone back to today, though the session ended on another banner
    expect([mention(odette), mention(sword), mention(odette, ['Vesna'])]).toEqual([1, 0, 0])
  })

  it('is offered once the banner is over, unless the user keeps them apart', () => {
    const { runs } = story()
    const data: PullData = { banners: [['character', '2026-01-01', '2026-01-20', ['Vesna'], [], 'T'], ['character', '2026-01-01', '2026-01-20', ['Odette'], [], 'T']], items: {}, standard: {}, filler: {} }
    expect(mergeOffers(G, data, runs, [], '2026-01-20')).toEqual([])
    expect(mergeOffers(G, data, runs, [], '2026-01-21').map((l) => l.map((r) => r.pulls))).toEqual([[30, 40]])
    expect(mergeOffers(G, data, runs, [runs[0].id], '2026-01-21')).toEqual([])
  })

  it('a corrected banner list reaches the part that followed, inside a merged run', () => {
    // Odette's banner was listed wrong, so her pull counted as a loss and the next entry started guaranteed.
    const runs = [
      run('v', { name: 'Vesna', featured: ['Vesna'], pulls: 30, joined: [{ id: 'v2', after: 10, startPity: 0, startGuaranteed: true, createdAt: '9999' }] }),
      run('o', { name: 'Wrong', featured: ['Wrong'], pulls: 10 }),
    ]
    const pulls = [pull('o', 10, 'Odette', 5)]
    const data: PullData = { banners: [['character', '2026-01-01', '2026-01-20', ['Vesna'], [], 'T'], ['character', '2026-01-01', '2026-01-20', ['Wrong', 'Odette'], [], 'T']], items: {}, standard: {}, filler: {} }
    const fixed = correctedRuns(G, data, runs, pulls)
    expect(fixed.find((r) => r.id === 'v')!.joined![0].startGuaranteed).toBe(false)
    expect(fixed.find((r) => r.id === 'v')!.startGuaranteed).toBe(false)
  })

  it("recruitment entries of one day aren't one banner", () => {
    const type = A.bannerTypes.find((t) => t.outside)!.id
    expect(splitBanners(A, [run('X', { type }), run('Y', { type })])).toEqual([])
  })
})
