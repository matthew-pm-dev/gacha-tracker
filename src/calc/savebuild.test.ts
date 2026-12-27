import { expect, it } from 'vitest'
import { addSeen, type PieceSeen, type Saving } from './savebuild'

const seen = (slot: string, cr: number, wornBy: string, own = false): PieceSeen => ({ piece: { slot, set: 'A', main: 'hp', stars: 5, substats: [{ id: 'cr', value: cr }] }, wornBy, own })
const run = (name: string | undefined, ...list: PieceSeen[]) => list.reduce<Saving>(addSeen, { slots: {}, name, open: null, onScreen: false })
const wearers = (s: Saving) => Object.fromEntries(Object.entries(s.slots).map(([slot, p]) => [slot, p!.wearer]))

it('takes every piece, and says who else wears it', () => {
  const s = run('Kujou Sara', seen('flower', 3, 'Kujou Sara', true), seen('plume', 3, 'Kujou Sars', true), seen('sands', 3, 'Lisa'), seen('goblet', 3, ''), seen('circlet', 3, 'Diluc', true))
  expect(wearers(s)).toEqual({ flower: undefined, plume: undefined, sands: 'Lisa', goblet: '', circlet: 'Diluc' })
  expect(s.open).toBe('circlet')
})

it('keeps the last one clicked in a slot', () => {
  const s = run('Amber', seen('flower', 3, 'Amber', true), seen('plume', 3, 'Amber', true), seen('flower', 5, ''))
  expect(s.slots.flower).toEqual({ piece: seen('flower', 5, '').piece, wearer: '' })
  expect(s.open).toBe('flower')
})

it('learns the name of a character the player names', () => {
  const s = run(undefined, seen('flower', 3, 'Lisa'), seen('plume', 3, 'My Name', true), seen('sands', 3, 'My Name'))
  expect(wearers(s)).toEqual({ flower: 'Lisa', plume: undefined, sands: undefined })
})

it("knows whether the character's own screen is open", () => {
  const screens = (...list: PieceSeen[]) => run('Amber', ...list).onScreen
  expect(screens(seen('flower', 3, 'Lisa'))).toBe(false)
  expect(screens(seen('flower', 3, 'Amber', true), seen('flower', 5, 'Lisa'))).toBe(true)
  expect(screens(seen('flower', 3, 'Amber', true), seen('flower', 5, 'Lisa', true))).toBe(false)
  expect(screens(seen('flower', 3, 'Amber'))).toBe(false)
})
