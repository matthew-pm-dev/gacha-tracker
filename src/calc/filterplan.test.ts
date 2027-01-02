import { expect, it } from 'vitest'
import { zzzGear as cfg } from '../games/gear/zzz'
import { equipOrder, filterCharacters, filterPlan } from './loadouts'

/** Sets by slot, 1 to 6. */
const build = (...sets: string[]) => sets.map((set, i) => ({ set, slot: String(i + 1) }))

it('needs no filter for the sets the game lists first', () => {
  const pieces = build('A', 'A', 'B', 'A', 'A', 'B')
  expect(filterPlan(cfg, pieces, ['A', 'B'])).toMatchObject({ listedFirst: true, sets: [{ set: 'A' }, { set: 'B' }], off: [] })
  expect(filterPlan(cfg, pieces, ['A', 'C']).listedFirst).toBe(false)
  expect(filterPlan(cfg, pieces).listedFirst).toBe(false)
})
it('takes single pieces of those along, and keeps others apart', () => {
  const pieces = build('C', 'A', 'B', 'A', 'A', 'A')
  const plan = filterPlan(cfg, pieces, ['A', 'B'])
  expect(plan.sets.map((s) => s.set)).toEqual(['A', 'B'])
  expect(plan.off).toEqual([{ set: 'C', slot: '1' }])
  expect(equipOrder(cfg, pieces)).toEqual(['1', '2', '3', '4', '5', '6'])
  // With a filter on, the single one needs another one too.
  expect(filterPlan(cfg, pieces).off.map((o) => o.set)).toEqual(['C', 'B'])
})
it('advises nothing of the kind for a build of only single pieces', () => {
  expect(filterPlan(cfg, build('A', 'B', 'C'), ['A', 'B'])).toMatchObject({ listedFirst: false, sets: [] })
})
it('finds someone by what the game calls them', () => {
  const list = [{ name: 'Alexandrina Sebastiane', short: 'Rina' }, { name: 'Ellen Joe', short: 'Ellen' }]
  expect(filterCharacters(list, { text: 'rina' }).map((c) => c.name)).toEqual(['Alexandrina Sebastiane'])
})
