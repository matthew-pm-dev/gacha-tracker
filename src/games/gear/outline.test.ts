import { describe, expect, it } from 'vitest'
import { genshinGear } from './genshin'
import { linkMakesRoom } from './outline'

const cfg = { cutOff: ['In'], outlines: { in: [60], flat: [5, 10, 25], tall: [0, 0, 60], far: [...Array<number>(11).fill(0), 60], part: [60, 60, 0, 0, 10] } }

describe('whether the link back makes room', () => {
  it('only for art that reaches it', () => {
    expect(linkMakesRoom(cfg, 'Tall')).toBe(true)
    expect(linkMakesRoom(cfg, 'Flat')).toBe(false)
    expect(linkMakesRoom(cfg, 'Far')).toBe(false) // further right than the link
  })
  it('not for what stays inside the box', () => {
    expect(linkMakesRoom(cfg, 'In')).toBe(false)
    expect(linkMakesRoom({ ...cfg, sticksOut: { Part: { from: 20 } } }, 'Part')).toBe(false)
    expect(linkMakesRoom({ ...cfg, sticksOut: { Tall: { until: 20 } } }, 'Tall')).toBe(false)
    expect(linkMakesRoom({ ...cfg, sticksOut: { Tall: { high: 20 } } }, 'Tall')).toBe(false)
  })
  it("does when it isn't known", () => expect(linkMakesRoom(cfg, 'New')).toBe(true))
  it('fits the real pictures', () => {
    expect(['Navia', 'Kachina', 'Clorinde'].map((n) => linkMakesRoom(genshinGear, n))).toEqual([true, true, true])
    expect(['Kaedehara Kazuha', 'Bennett', 'Eula'].map((n) => linkMakesRoom(genshinGear, n))).toEqual([false, false, false])
  })
})
