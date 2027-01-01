import { describe, expect, it } from 'vitest'
import { genshinGear as cfg } from '../games/gear/genshin'
import { findStars, panelLines, readSubstat } from '../games/gear/panels/genshin'
import { compareLines, fitsTogether, matchButton, matchMain, matchPiece, rollCounts, substatTotals, verdict, type Substat } from './gear'
import { cutLine, keepDarkest, textReplaced } from './gearscreen'

describe('readSubstat', () => {
  it('reads names and values', () => {
    expect(readSubstat(cfg, 'CRIT Rate+7.4%', 5)).toEqual({ id: 'cr', value: 7.4 })
    expect(readSubstat(cfg, '· Elemental Mastery+40', 5)).toEqual({ id: 'em', value: 40 })
    expect(readSubstat(cfg, 'HP+239 (unactivated)', 5)).toEqual({ id: 'hp', value: 239 })
  })
  it('tells HP from HP%', () => {
    expect(readSubstat(cfg, 'HP+430', 4)?.id).toBe('hp')
    expect(readSubstat(cfg, 'HP+5.3%', 5)?.id).toBe('hp%')
  })
  it('accepts a wrong letter in a long name only', () => {
    expect(readSubstat(cfg, 'Elementa1 Mastery+40', 5)?.id).toBe('em')
    expect(readSubstat(cfg, 'WTK+51', 5)).toBeNull()
  })
  it('rejects what the game cannot show', () => {
    expect(readSubstat(cfg, 'CRIT Rate+8.0%', 5)).toBeNull()
    expect(readSubstat(cfg, 'CRIT Rate+74%', 5)).toBeNull()
    expect(readSubstat(cfg, 'DEF+)9', 5)).toBeNull()
    expect(readSubstat(cfg, '', 5)).toBeNull()
  })
})

describe('checks against what the game can show', () => {
  const stat = (id: string) => cfg.substats.find((s) => s.id === id)!
  it('knows how many rolls a value takes', () => {
    expect(rollCounts(cfg, stat('cr'), 5, 3.9)).toEqual([1])
    expect(rollCounts(cfg, stat('cr'), 5, 7.4)).toEqual([2])
    expect(rollCounts(cfg, stat('cr'), 5, 8.4)).toEqual([])
    expect(rollCounts(cfg, stat('em'), 4, 32)).toEqual([2])
  })
  it('adds up the rolls of a whole piece', () => {
    const good = [{ id: 'cr', value: 10.5 }, { id: 'cd', value: 21 }, { id: 'atk', value: 19 }, { id: 'er', value: 5.2 }]
    expect(fitsTogether(cfg, good, 5)).toBe(true) // 3 + 3 + 1 + 1
    expect(fitsTogether(cfg, [{ id: 'cr', value: 3.5 }, ...good.slice(1)], 5)).toBe(false)
    expect(fitsTogether(cfg, good, 5, 'cr')).toBe(false)
    expect(fitsTogether(cfg, [good[0], good[0], good[2], good[3]], 5)).toBe(false)
  })
  it('finds the piece despite extra characters, and nothing when it is something else', async () => {
    const sets = await cfg.sets()
    expect(matchPiece(sets, "Instructor's Cap i}")).toEqual({ set: 'Instructor', slot: 'circlet', name: "Instructor's Cap" })
    expect(matchPiece(sets, "Moment That Ceased: ~ Upon Waking From Grand Dreams .")?.slot).toBe('sands')
    expect(matchPiece(sets, 'Max HP ATK DEF')).toBeNull()
    expect(matchPiece(sets, '')).toBeNull()
  })
  it('takes the main stat from the slot, and only when the value agrees', () => {
    expect(matchMain(cfg, 'ATK', '3n', 'plume', 5)).toBe('atk')
    expect(matchMain(cfg, 'ATK', '46.6%', 'sands', 5)).toBe('atk%')
    expect(matchMain(cfg, 'ATK', '45.6%', 'sands', 5)).toBeNull()
    expect(matchMain(cfg, 'CRIT Rate', '23.2%', 'circlet', 4)).toBe('cr')
    // Only two letters from Pyro's, which comes first.
    expect(matchMain(cfg, 'Hydro DMG Bonus', '46.6%', 'goblet', 5)).toBe('hydro')
    expect(matchMain(cfg, 'Ydro DMG Bonus', '46.6%', 'goblet', 5)).not.toBe('pyro')
  })
})

describe('verdict', () => {
  const piece: Substat[] = [{ id: 'cr', value: 3.9 }, { id: 'cd', value: 7.8 }, { id: 'atk', value: 19 }, { id: 'em', value: 23 }]
  const other = { id: 'hp', value: 299 }
  it('needs every line for a match', () => {
    expect(verdict(piece, piece)).toBe('match')
    expect(verdict([piece[0], piece[1], piece[2], null], piece)).toBe('unsure')
  })
  it('calls a miss once two lines differ, whatever the rest', () => {
    expect(verdict([other, other, null, null], piece)).toBe('miss')
  })
  it('looks again when only one line differs', () => {
    expect(verdict([other, piece[1], piece[2], piece[3]], piece)).toBe('unsure')
    expect(compareLines([other, piece[1], null, piece[3]], piece)).toEqual({ same: 2, different: 1, odd: [0] })
  })
})

// A made-up panel: colored background, gold blocks for stars, white blocks for text.
const [W, H] = [570, 1140]
function panel(starsY: number, stars: number, marks: [x: number, y: number, w: number, h: number][] = []) {
  const px = new Uint8ClampedArray(W * H * 4)
  const fill = (x: number, y: number, w: number, h: number, c: number[]) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px.set([...c, 255], (j * W + i) * 4)
  }
  fill(0, 0, W, H, [40, 130, 180])
  for (let s = 0; s < stars; s++) fill(12 + s * 45, starsY - 18, 36, 36, [255, 204, 50])
  for (const m of marks) fill(...m, [250, 250, 250])
  return px
}

describe('the panel', () => {
  it('finds and counts the stars', () => {
    expect(findStars(panel(277, 5), W, H, 1)).toEqual({ y: 276.5, count: 5 })
    expect(findStars(panel(331, 4), W, H, 1)?.count).toBe(4)
    expect(findStars(panel(277, 0), W, H, 1)).toBeNull()
  })
  it('is not fooled by a glow of the same color', () => {
    const glow = panel(277, 0)
    for (let y = 260; y < 296; y++) for (let x = 0; x < 300; x++) glow.set([255, 204, 50, 255], (y * W + x) * 4)
    expect(findStars(glow, W, H, 1)).toBeNull()
  })
  it('cuts out a line as dark text on white', () => {
    const [first] = panelLines(277, 1).substats
    const cut = cutLine(panel(277, 5, [[60, first.y + 10, 20, 20]]), W, H, first)
    expect(cut.data.some((v) => v < 30)).toBe(true)
    expect(cut.data[0]).toBe(255)
  })
  it('knows another piece from something drifting by', () => {
    const lines = panelLines(277, 1).substats
    const y = lines[0].y + 10
    const before = panel(277, 5, [[60, y, 20, 20]])
    const flake = panel(277, 5, [[60, y, 20, 20], [75, y, 60, 20]])
    expect(textReplaced(before, flake, W, H, lines)).toBe(false)
    expect(textReplaced(before, panel(277, 5, [[150, y, 20, 20]]), W, H, lines)).toBe(true)
    keepDarkest(flake, before)
    expect(flake).toEqual(before)
  })
})

describe('who wears a piece', () => {
  it('goes by the words on the button', () => {
    expect(['Remove', 'Rernove', 'Switch', 'Equip', '', 'Rem'].map((t) => matchButton(cfg, t))).toEqual(['own', null, 'other', 'empty', null, null])
    expect([matchButton(cfg, 'Remove.'), matchButton(cfg, 'Swltch')]).toEqual(['own', 'other'])
  })
})

describe('substatTotals', () => {
  const piece = (...subs: [string, number][]) => ({ stars: 5, substats: subs.map(([id, value]) => ({ id, value })) })
  it('adds up the good ones of all pieces, crit first and flat stats last', () => {
    const pieces = [piece(['hp', 239], ['er', 5.2], ['em', 21], ['cd', 7.8]), piece(['hp%', 4.7], ['cr', 3.1], ['cd', 7], ['def', 19])]
    expect(substatTotals(cfg, pieces, ['hp', 'hp%', 'em', 'er', 'cr', 'cd', 'atk%']).map((t) => [t.id, t.value])).toEqual([['cr', 3.1], ['cd', 14.8], ['hp%', 4.7], ['em', 21], ['er', 5.2], ['hp', 239]])
  })
})
