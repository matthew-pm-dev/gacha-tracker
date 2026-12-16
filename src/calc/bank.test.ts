import { describe, expect, it } from 'vitest'
import { GAMES } from '../games'
import { endfield } from '../games/endfield'
import { genshin } from '../games/genshin'
import { hi3 } from '../games/hi3'
import { bankTotal, groupPulls, plannedPulls, rowPulls } from './bank'

describe('pull bank', () => {
  const wishes = genshin.bank!.groups[0]

  it('matches the Genshin sheet: 1,877 Starglitter = 375 wishes, 9,321 Genesis = 58', () => {
    expect(rowPulls(wishes, 'starglitter', 1877)).toBe(375)
    expect(rowPulls(wishes, 'genesis', 9321)).toBe(58)
    expect(groupPulls(wishes, { starglitter: 1877, genesis: 9321 }).rawPulls).toBe(433)
  })

  it('adds Primogems and Genesis Crystals before rounding down', () => {
    // Rounded separately (as the sheet does) this would be 0 + 0.
    expect(groupPulls(wishes, { primogem: 100, genesis: 100 }).rawPulls).toBe(1)
    expect(groupPulls(wishes, { fate: 3, primogem: 159 }).rawPulls).toBe(3)
  })

  it('keeps Starglitter remainders out of the pool', () => {
    // 4 Starglitter (128 Primogems worth) + 32 Primogems is not a wish.
    expect(groupPulls(wishes, { starglitter: 4, primogem: 32 }).rawPulls).toBe(0)
  })

  it('Endfield: Origeometry shows as the possible extra on each side', () => {
    const [hh, arsenal] = endfield.bank!.groups
    const amounts = { oroberyl: 1810, chartered: 2, origeometry: 348, arsenal: 31930 }
    const a = groupPulls(hh, amounts)
    expect([a.rawPulls, a.maxPulls]).toEqual([5, 5 + 52]) // (1,810 + 1,000) / 500 = 5; + 26,100 Oroberyl
    expect(a.maxPulls).toBe(Math.floor((1810 + 1000 + 348 * 75) / 500))
    const b = groupPulls(arsenal, amounts)
    expect(b.rawUnits).toBe(31930)
    expect(b.extraUnits).toBe(348 * 25)
    expect([b.rawPulls, b.maxPulls]).toEqual([161, Math.floor((31930 + 8700) / 198)])
  })

  it('Endfield: Bond Quota buys permits at 25 each, leftovers not mixed with Oroberyl', () => {
    const [hh] = endfield.bank!.groups
    expect(groupPulls(hh, { bond: 74 }).rawPulls).toBe(2) // 74 / 25 = 2, 24 left over
    expect(groupPulls(hh, { bond: 24, oroberyl: 499 }).rawPulls).toBe(0) // 24 quota + 499 Oroberyl is not a pull
    expect(groupPulls(hh, { bond: 50, chartered: 3, oroberyl: 1000 }).rawPulls).toBe(2 + 3 + 2)
  })

  it('Endfield: next-banner pulls go to Headhunting; the login event always gives at least 2', () => {
    const cfg = endfield.bank!
    expect(plannedPulls(cfg, undefined)).toEqual({ headhunting: 2 }) // login event day 1 only
    expect(plannedPulls(cfg, { 'next-bundle': true })).toEqual({ headhunting: 12 })
    expect(plannedPulls(cfg, { 'next-bundle': true, dossier: true, 'quota-shop': true })).toEqual({ headhunting: 27 })
    expect(plannedPulls(cfg, { 'next-bundle': false, dossier: true, 'login-event': 4 })).toEqual({ headhunting: 14 })
    expect(plannedPulls(cfg, { 'login-event': 5 })).toEqual({ headhunting: 5 })
    expect(plannedPulls(cfg, { 'login-event': 3 })).toEqual({ headhunting: 2 }) // not a choice: back to the default
  })

  it('HI3: cards plus Crystals, and the Crystal-equivalent total', () => {
    const [expansion, focused] = hi3.bank!.groups
    const amounts = { crystal: 5000, expansion: 10, focused: 3 }
    expect(groupPulls(expansion, amounts)).toMatchObject({ rawPulls: 10, extraPulls: 17, maxPulls: 27 })
    expect(groupPulls(focused, amounts)).toMatchObject({ rawPulls: 3, maxPulls: 20 })
    expect(bankTotal(hi3.bank!, amounts)).toBe(5000 + 13 * 280)
  })

  it('every game has a bank whose sources point at its own rows', () => {
    for (const g of GAMES) {
      expect(g.bank, g.id).toBeDefined()
      const ids = new Set(g.bank!.currencies.map((c) => c.id))
      for (const grp of g.bank!.groups) for (const s of grp.sources) expect(ids.has(s.id), `${g.id}:${s.id}`).toBe(true)
    }
  })
})
