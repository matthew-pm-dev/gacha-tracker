import { describe, expect, it } from 'vitest'
import type { Banner, Pull } from '../db/types'
import { WEAPON_TYPES } from '../games/bannerartkey'
import { hsr } from '../games/hsr'
import type { PullData } from '../games/pulldata'
import type { PullConfig } from '../games/types'
import { zzz } from '../games/zzz'
import { bannerType, firstStillSure, nextIsFeatured, pullRows, runEnd, startFor } from './pulls'
import { choiceFromData, correctedRuns, findRun, newRun, pickUp } from './session'
import { standing } from './standing'

// Banners with a pity of their own: ZZZ's Rescreening and HSR's Fate warps. All pulls are made up.

const Z = zzz.pulls!
const H = hsr.pulls!

let seq = 0
const at = () => String(++seq).padStart(4, '0')
const run = (id: string, over: Partial<Banner> = {}): Banner => ({ id, gameId: 'zzz', type: 'character', name: id, startDate: '2026-01-01', featured: [id], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: at(), updatedAt: '', ...over })
const pull = (bannerId: string, n: number, name: string, rarity: number): Pull => ({ id: `p${++seq}`, gameId: 'zzz', bannerId, n, name, rarity, kind: 'character', createdAt: at() })
const rerun = (id: string, over: Partial<Banner> = {}) => run(id, { type: 'rescreening', featured: ['Ann', 'Bo', 'Cy'], ...over })
const type = (cfg: PullConfig, id: string) => bannerType(cfg, id)!

describe("ZZZ's Rescreening: the first S is always a featured one", () => {
  it('then it is a 50/50 with a guarantee', () => {
    const r = rerun('r', { pulls: 80 })
    const ps = [pull('r', 20, 'Ann', 4), pull('r', 50, 'Lost', 4), pull('r', 70, 'Bo', 4)]
    expect(pullRows(Z, [r], ps).map((x) => x.outcome)).toEqual(['guaranteed', 'lost', 'guaranteed'])
    expect(firstStillSure(Z, r, [])).toBe(true)
    expect(nextIsFeatured(Z, r, [])).toBe(true)
    expect(nextIsFeatured(Z, r, ps.slice(0, 1))).toBe(false)
    expect(nextIsFeatured(Z, r, ps.slice(0, 2))).toBe(true)
  })

  it('a guarantee from an earlier one stays owed after it', () => {
    const r = rerun('r', { startGuaranteed: true, pulls: 60 })
    const ps = [pull('r', 20, 'Ann', 4), pull('r', 50, 'Bo', 4)]
    expect(runEnd(Z, r, ps.slice(0, 1)).guaranteed).toBe(true)
    expect(runEnd(Z, r, ps).guaranteed).toBe(false)
    expect(pullRows(Z, [r], ps).map((x) => x.outcome)).toEqual(['guaranteed', 'guaranteed'])
  })

  it('the worst case: 90 until it came, then 180, and 90 again after a loss', () => {
    const t = type(Z, 'rescreening')
    const r = rerun('r', { pulls: 30 })
    expect(standing(Z, t, [], [], null)).toMatchObject({ guaranteed: true, owed: false, worst: { pulls: 90, built: 0 } })
    expect(standing(Z, t, [r], [], r)).toMatchObject({ guaranteed: true, owed: false, worst: { pulls: 90, built: 30 } })
    const won = [pull('r', 10, 'Ann', 4)]
    expect(standing(Z, t, [r], won, r)).toMatchObject({ guaranteed: false, worst: { pulls: 180, built: 20 } })
    expect(standing(Z, t, [r], [...won, pull('r', 25, 'Lost', 4)], r)).toMatchObject({ guaranteed: true, owed: true, worst: { pulls: 90, built: 5 } })
    // The next period starts over with a sure one, and the pity carries.
    expect(standing(Z, t, [r], won, null)).toMatchObject({ guaranteed: true, owed: false, worst: { pulls: 90, built: 20 } })
    expect(standing(Z, type(Z, 'reverberation'), [], [], null).worst).toMatchObject({ pulls: 80 })
  })
})

const list: PullData = {
  banners: [
    ['character', '2026-01-01', '2026-01-20', ['One'], [], 'A'],
    ['rescreening', '2026-01-21', '2026-02-05', ['Ann', 'Bo', 'Cy'], [], 'Exclusive Rescreening'],
    ['character', '2026-02-06', '2026-02-26', ['Two'], [], 'B'],
    ['character', '2026-02-27', '2026-03-10', ['Three'], [], 'C'],
    ['collab', '2026-01-10', '', ['Fay'], [], 'F', 'unknown'],
    ['collab', '2026-01-10', '', ['Gus'], [], 'G', 'unknown'],
  ],
  items: {},
  standard: {},
  filler: {},
}
const Zlist = { ...list, banners: list.banners.filter((b) => b[0] !== 'collab') }
const Hlist = { ...list, banners: list.banners.filter((b) => b[0] !== 'rescreening') }

describe('pity never crosses over', () => {
  it('in either direction', () => {
    const runs = [run('One', { pulls: 30 }), rerun('r', { startDate: '2026-01-21', pulls: 12 })]
    expect(startFor(Z, 'character', runs, []).pity).toBe(30)
    expect(startFor(Z, 'rescreening', runs, []).pity).toBe(12)
    expect(startFor(Z, 'reverberation', runs, []).pity).toBe(0)
  })

  it('all Fate warps share theirs', () => {
    const fay = run('Fay', { type: 'collab', startDate: '2026-01-10', pulls: 25 })
    const gus = choiceFromData(H, list.banners[5])
    expect(newRun(H, gus, [fay], [], '2026-06-01')).toMatchObject({ type: 'collab', startPity: 25 })
    expect(startFor(H, 'character', [fay], []).pity).toBe(0)
  })
})

describe('runs saved before these had their own type', () => {
  // One leaves 30; the rerun went on from there to 40 and gave a unit at 35, so it left 5; Two went on from that.
  const one = run('One', { pulls: 30 })
  const mixed = run('r', { startDate: '2026-01-21', featured: ['Ann', 'Bo', 'Cy'], startPity: 30, pulls: 10 })
  const two = run('Two', { startDate: '2026-02-06', startPity: 5, pulls: 8 })
  const three = run('Three', { startDate: '2026-02-27', startPity: 13, pulls: 1 })
  const got = [pull('r', 5, 'Ann', 4)]
  const by = (runs: Banner[]) => Object.fromEntries(runs.map((r) => [r.id, [r.type, r.startPity, r.startGuaranteed]]))

  it('are moved, and the starts after them follow, further on too', () => {
    const out = correctedRuns(Z, Zlist, [one, mixed, two, three], got)
    expect(by(out)).toEqual({ r: ['rescreening', 0, false], Two: ['character', 30, false], Three: ['character', 38, false] })
    const after = [one, mixed, two, three].map((r) => out.find((o) => o.id === r.id) ?? r)
    expect(correctedRuns(Z, Zlist, after, got)).toEqual([]) // nothing left to do
  })

  it('a start the user set stays, and so does everything after it', () => {
    const own = { ...two, startPity: 22 }
    expect(by(correctedRuns(Z, Zlist, [one, mixed, own, { ...three, startPity: 30 }], got))).toEqual({ r: ['rescreening', 0, false] })
  })

  it('a loss there no longer makes the next normal one guaranteed', () => {
    const out = correctedRuns(Z, Zlist, [one, mixed, { ...two, startGuaranteed: true }], [...got, pull('r', 8, 'Lost', 4)])
    expect(out.find((r) => r.id === 'Two')).toMatchObject({ startGuaranteed: false })
  })

  it('a Fate banner is found whatever first day it was added with, and keeps that day', () => {
    const fay = run('Fay', { startDate: '2026-01-15', startPity: 30, pulls: 9 })
    const next = run('Two', { startDate: '2026-02-06', startPity: 39, pulls: 8 })
    const out = correctedRuns(H, Hlist, [one, fay, next], [])
    expect(by(out)).toEqual({ Fay: ['collab', 0, false], Two: ['character', 30, false] })
    const moved = out.find((r) => r.id === 'Fay')!
    expect(moved.startDate).toBe('2026-01-15')
    const choice = choiceFromData(H, list.banners[4])
    expect(findRun(H, [moved], choice)?.id).toBe('Fay')
    expect(pickUp(H, choice, [moved], [], '2026-06-01')).toMatchObject({ goesOn: true, pulls: 9, pity: 9 })
  })

  it('leaves normal banners of the same units alone', () => {
    const ann = run('Ann', { startDate: '2025-06-01', pulls: 3 })
    expect(correctedRuns(Z, Zlist, [ann], [])).toEqual([])
  })
})

it("the updater's list of weapon types agrees with the settings", () => {
  for (const cfg of [Z, H]) for (const t of cfg.bannerTypes) expect([t.id, WEAPON_TYPES.has(t.id)]).toEqual([t.id, t.kind === 'weapon'])
})
