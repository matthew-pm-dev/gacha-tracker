import { describe, expect, it } from 'vitest'
import type { Banner, Pull } from '../db/types'
import { arknights } from '../games/arknights'
import { chanceText, chanceWith, oddsByPull, type OddsStart, planOdds, pullsForChance, topChance } from './odds'
import { bannerType } from './pulls'
import type { BannerChoice } from './session'

// Made-up banners, operators and numbers.

const A = arknights.pulls!
const rate = A.topRate!
const type = { hardPity: 99, softPity: 51 }

describe('chance per pull', () => {
  it('follows the published steps: 2% up to 50, then 2 more points a pull, certain on the 99th', () => {
    expect([1, 50, 51, 52, 54, 59, 74, 98, 99].map((n) => Math.round(topChance(rate, type, n) * 100))).toEqual([2, 2, 4, 6, 10, 20, 50, 98, 100])
  })
})

/** Pulls until the unit, played out with a seeded random generator. */
function simulate(s: OddsStart, times: number): number[] {
  let seed = 12345
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return Array.from({ length: times }, () => {
    let pity = s.pity
    let haveOther = false
    for (let n = 1; ; n++) {
      if (s.sureBy != null && n >= s.sureBy) return n
      pity++
      if (random() >= topChance(rate, type, pity)) continue
      pity = 0
      const got = (s.got ?? 0) + (haveOther ? 1 : 0)
      const focus = s.focus?.[got]
      const x = random()
      if (focus != null && n > focus) {
        if (got > 0 || x < s.share / (s.share + (s.otherShare ?? 0))) return n
        haveOther = true
      } else if (x < s.share) return n
      else if (x < s.share + (haveOther ? 0 : (s.otherShare ?? 0))) haveOther = true
    }
  })
}

describe('odds by number of pulls', () => {
  const cases: Record<string, OddsStart> = {
    'one featured, next one after 150': { pity: 23, share: 0.5, focus: [150] },
    'a specific one of two, after 150 and 300': { pity: 0, share: 0.25, otherShare: 0.25, focus: [150, 300] },
    'the missing one, 160 pulls in': { pity: 30, share: 0.25, got: 1, focus: [0, 140] },
    'certain by 120': { pity: 0, share: 0.5, sureBy: 120 },
    'given at 300': { pity: 0, share: 0.35, sureBy: 300 },
  }
  for (const [name, start] of Object.entries(cases))
    it(`matches played-out pulls: ${name}`, () => {
      const times = 30_000
      const took = simulate(start, times)
      const odds = oddsByPull(rate, type, start)
      for (const n of [10, 50, 100, 119, 151, 200, 280, 330]) {
        const seen = took.filter((t) => t <= n).length / times
        expect(Math.abs(chanceWith(odds, n) - seen), `${n} pulls`).toBeLessThan(0.012)
      }
    })

  it('never goes down, and ends at certain', () => {
    for (const start of Object.values(cases)) {
      const odds = oddsByPull(rate, type, start)
      expect(odds.every((p, i) => i === 0 || p >= odds[i - 1])).toBe(true)
      expect(odds.at(-1)).toBe(1)
    }
  })

  it('the 150th pull is still a 50/50; the one after it is not', () => {
    const at150 = oddsByPull(rate, type, { pity: 98, share: 0.5, focus: [1] })
    expect(at150[1]).toBeCloseTo(0.5)
    expect(oddsByPull(rate, type, { pity: 98, share: 0.5, focus: [0] })).toEqual([0, 1])
  })

  it('with every 6★ a featured one, certain at the hard pity', () => {
    const odds = oddsByPull(rate, type, { pity: 23, share: 1 })
    expect(odds.length - 1).toBe(76)
    expect(chanceWith(odds, 76)).toBe(1)
  })

  it('finds the pulls for a chance', () => {
    const odds = oddsByPull(rate, type, { pity: 0, share: 0.5, sureBy: 120 })
    const half = pullsForChance(odds, 0.5)!
    expect(odds[half]).toBeGreaterThanOrEqual(0.5)
    expect(odds[half - 1]).toBeLessThan(0.5)
    expect(pullsForChance([0, 0.1], 0.5)).toBeNull()
    expect(chanceWith(odds, 0)).toBe(0)
  })

  it('writes chances without ever rounding up to 100%', () => {
    expect([0, 0.004, 0.584, 0.8628, 0.9952, 0.99999, 1].map(chanceText)).toEqual(['0%', '<1%', '58%', '86%', '99.5%', '99.9%', 'certain'])
  })
})

describe('the planning table', () => {
  const run = (over: Partial<Banner> & Pick<Banner, 'id' | 'type'>): Banner => ({
    gameId: 'arknights', name: over.id, startDate: '2026-03-01', featured: ['Ann', 'Bo'], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: '2026-03-01', updatedAt: '', ...over,
  })
  const pull = (bannerId: string, n: number, name: string): Pull => ({ id: `${bannerId}${n}`, gameId: 'arknights', bannerId, n, name, rarity: 6, kind: 'character', createdAt: '2026-03-02' })
  const live = (t: string, name: string, featured = ['Ann', 'Bo']): BannerChoice => ({ type: t, name, startDate: '2026-03-01', endDate: '2026-03-14', featured, featuredMinor: [], title: name })
  const line = (lines: ReturnType<typeof planOdds>, name: string, goal?: string) => lines.filter((l) => l.row.name === name && l.row.goal === goal)

  it('lists every kind to save for, and the rare ones only while they run', () => {
    expect(planOdds(A, [], [], []).map((l) => l.row.name)).toEqual(['Event', 'Standard', 'Standard', 'Crossover', 'Limited', 'Kernel', 'Kernel'])
    expect(planOdds(A, [live('joint', 'Joint Operation 1', ['Ann', 'Bo', 'Cy', 'Di'])], [], []).map((l) => l.row.name)).toContain('Joint Operation')
  })

  it('every line is a banner type with the settings it needs', () => {
    for (const r of A.plan!) expect(bannerType(A, r.type)?.rateUp, r.type).toBeGreaterThan(0)
  })

  it('shares pity where the banners do, and starts limited and crossover from 0', () => {
    const lines = planOdds(A, [], [run({ id: 's', type: 'standard', pulls: 25 }), run({ id: 'l', type: 'limited', pulls: 40 })], [])
    expect(Object.fromEntries(lines.map((l) => [l.row.name, l.pity]))).toEqual({ Event: 25, Standard: 25, Crossover: 0, Limited: 0, Kernel: 0 })
  })

  it('says what makes the unit certain', () => {
    const lines = planOdds(A, [], [], [])
    expect(lines.map((l) => l.limit)).toEqual([
      { kind: 'next', pulls: 150, of: 150 }, { kind: 'next', pulls: 150, of: 150 }, { kind: 'next', pulls: 300, of: 300 }, { kind: 'by', pulls: 120, of: 120 }, { kind: 'by', pulls: 300, of: 300 }, { kind: 'next', pulls: 150, of: 150 }, { kind: 'next', pulls: 300, of: 300 },
    ])
  })

  it('counts what was already pulled on a banner, on a line of its own', () => {
    const e = run({ id: 'e', type: 'event', name: 'Ann', featured: ['Ann'], pulls: 40 })
    const lines = planOdds(A, [live('event', 'Ann', ['Ann']), live('event', 'Cy', ['Cy'])], [e], [])
    const [mine, fresh] = line(lines, 'Event')
    expect(mine).toMatchObject({ run: { id: 'e' }, pity: 40, limit: { kind: 'next', pulls: 110, of: 150 } })
    expect(fresh).toMatchObject({ run: null, pity: 40, limit: { kind: 'next', pulls: 150 } })
    expect(fresh.banners.map((b) => b.name)).toEqual(['Cy'])
  })

  it('partway through a limited or crossover banner, its own pity and count apply', () => {
    const l = run({ id: 'l', type: 'limited', name: 'L', pulls: 260 })
    const c = run({ id: 'c', type: 'crossover', name: 'C', featured: ['Cy'], pulls: 100 })
    const lines = planOdds(A, [live('limited', 'L'), live('crossover', 'C', ['Cy'])], [l, c], [pull('l', 250, 'Zed'), pull('c', 70, 'Cy')])
    expect(line(lines, 'Limited', 'the limited one')[0]).toMatchObject({ pity: 10, limit: { kind: 'by', pulls: 40, of: 300 } })
    expect(line(lines, 'Crossover')[0]).toMatchObject({ pity: 30, got: 1, limit: { kind: 'by', pulls: 90, of: 120 } }) // counts again from the 70th
  })

  it('standard with one of the two got: the specific one is the one missing', () => {
    const s = run({ id: 's', type: 'standard', name: 'S', pulls: 160 })
    const lines = planOdds(A, [live('standard', 'S')], [s], [pull('s', 155, 'Ann')])
    expect(line(lines, 'Standard', 'a specific one')[0]).toMatchObject({ got: 1, limit: { kind: 'next', pulls: 140, of: 300 } })
    const both = planOdds(A, [live('standard', 'S')], [s], [pull('s', 100, 'Bo'), pull('s', 155, 'Ann')])
    expect(line(both, 'Standard', 'a specific one')[0]).toMatchObject({ got: 2, limit: null })
  })
})
