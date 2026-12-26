import { describe, expect, it } from 'vitest'
import { arknightsRecruit as cfg } from '../games/recruit/arknights'
import type { RecruitConfig } from '../games/recruit/types'
import { bestPicked, checkTimer, goodCombos, matchTag, nextReading, nextTimer, readTimer, recruitPool, robotCombos, type TimerMemory } from './recruit'

const small: RecruitConfig = {
  ...cfg,
  operators: [
    ['Bot', 1, ['Guard', 'Robot']],
    ['Rookie', 2, ['Guard', 'Starter']],
    ['Three', 3, ['Guard', 'DPS']],
    ['Four', 4, ['Guard', 'Slow', 'DPS']],
    ['Five', 5, ['Sniper', 'Slow', 'DPS']],
    ['Five B', 5, ['Guard', 'Nuker']],
    ['Six', 6, ['Guard', 'Slow']],
  ],
}
const names = (tags: string[]) => recruitPool(small, tags).map((o) => o.name)

describe('matchTag', () => {
  it('reads every tag, whatever the case and dashes', () => {
    for (const t of cfg.tags) expect(matchTag(` ${t.toUpperCase().replace('-', ' ')}\n`, cfg.tags)).toBe(t)
  })
  it('allows one wrong letter', () => {
    expect(matchTag('Heallng', cfg.tags)).toBe('Healing')
    expect(matchTag('4 Survival', cfg.tags)).toBe('Survival')
  })
  it('does not guess from part of a tag', () => {
    for (const t of ['', 'DP', 'or Operator', 'Operator', 'Supporte', 'Ni', 'covery']) expect(matchTag(t, cfg.tags)).toBeNull()
  })
})

describe('nextReading', () => {
  const last = ['Medic', 'Supporter', 'Slow', 'Survival', 'AoE']
  it('takes a full set', () => {
    expect(nextReading(last, null)).toEqual({ kind: 'clear', tags: last })
    const other = ['Guard', 'Caster', 'Slow', 'Robot', 'Melee']
    expect(nextReading(other, last)).toEqual({ kind: 'clear', tags: other })
  })
  it('keeps the last set while one or two tags are covered', () => {
    expect(nextReading(['Medic', 'Supporter', 'Slow', null, 'AoE'], last)).toEqual({ kind: 'covered', tags: last, slots: [3] })
    expect(nextReading(['Medic', 'Support', 'Slow', null, 'AoE'], last)).toEqual({ kind: 'covered', tags: last, slots: [1, 3] })
  })
  it('does not reuse an old tag after a refresh', () => {
    const tags = ['Guard', 'Caster', null, 'Robot', 'Melee']
    expect(nextReading(tags, last)).toEqual({ kind: 'unclear', tags, slots: [2] })
    expect(nextReading([null, null, null, null, 'AoE'], last).kind).toBe('unclear')
  })
  it('corrects a tag that was half covered when first read', () => {
    const half = ['Medic', 'Support', 'Slow', 'Survival', 'AoE']
    expect(nextReading(last, half)).toEqual({ kind: 'clear', tags: last })
  })
})

describe('recruitPool', () => {
  it('leaves out the lowest and highest rarities', () => {
    expect(names(['Guard'])).toEqual(['Three', 'Four', 'Five B'])
    expect(names(['Starter'])).toEqual([])
  })
  it('gives one rarity for the special tags, the top one first', () => {
    expect(names(['Top Operator', 'Guard'])).toEqual(['Six'])
    expect(names(['Senior Operator'])).toEqual(['Five', 'Five B'])
    expect(names(['Senior Operator', 'Top Operator'])).toEqual(['Six'])
  })
})

describe('goodCombos', () => {
  const show = (c: RecruitConfig, tags: string[]) => goodCombos(c, tags).map((x) => `${x.stars} ${x.tags.join('+')}`)
  it('puts the highest guarantee first, then the smallest pool', () => {
    expect(show(small, ['Guard', 'DPS', 'Slow', 'Nuker'])).toEqual(['5 Nuker', '4 Guard+Slow', '4 Slow'])
    expect(show(small, ['Sniper', 'Slow', 'Top Operator'])).toEqual(['6 Top Operator', '5 Sniper', '4 Slow'])
    expect(show(cfg, ['Summon', 'Healing', 'Support', 'Caster'])).toEqual(['5 Healing+Caster', '4 Summon', '4 Healing+Support', '4 Support'])
  })
  it('puts a sure 5★ or 6★ above anything that can give less, however many can come', () => {
    const list = goodCombos(cfg, ['Top Operator', 'Senior Operator', 'Summon', 'Slow', 'Specialist'], 3)
    const lowest = list.map((c) => Math.min(...c.pool.map((o) => o.stars)))
    expect(lowest).toEqual([...lowest].sort((a, b) => b - a))
    const at = (tag: string) => list.findIndex((c) => c.tags.join() === tag)
    expect(list[at('Senior Operator')].pool.length).toBeGreaterThan(50)
    expect(list[at('Summon')].pool.map((o) => o.stars)).toEqual([4, 5])
    expect(at('Top Operator')).toBeLessThan(at('Senior Operator'))
    expect(at('Senior Operator')).toBeLessThan(at('Summon'))
  })
  it('leaves out tags that add nothing', () => {
    expect(show(small, ['Guard', 'Nuker', 'Senior Operator'])).toEqual(['5 Guard+Senior Operator', '5 Nuker', '5 Senior Operator'])
  })
  it('includes 3★ ones when asked, last', () => {
    expect(show(small, ['Guard', 'DPS', 'Slow'])).toEqual(['4 Guard+Slow', '4 Slow'])
    expect(goodCombos(small, ['Guard', 'DPS', 'Slow'], 3).map((c) => `${c.stars} ${c.tags.join('+')}`)).toEqual(['4 Guard+Slow', '4 Slow', '3 Guard+DPS', '3 Guard', '3 DPS'])
  })
  // Compared with the wiki's lists (arknights.wiki.gg, Recruitment/Tag combinations).
  it('agrees with known combos', () => {
    expect(goodCombos(cfg, ['Sniper', 'Medic', 'Melee', 'Healing', 'Starter'])).toEqual([])
    expect(recruitPool(cfg, ['Nuker']).map((o) => o.name)).toEqual(['Cutter', 'Firewatch', 'Leonhardt'])
    expect(show(cfg, ['Guard', 'Defense'])).toEqual(['5 Guard+Defense'])
    expect(recruitPool(cfg, ['Defender', 'Shift']).map((o) => o.name)).toEqual(['Croissant'])
  })
})

describe('robotCombos', () => {
  const show = (tags: string[]) => robotCombos(cfg, tags).map((c) => `${c.tags.join('+')}: ${c.pool.map((o) => `${o.name} ${o.stars}`).join(', ')}`)
  it('finds the robot each tag narrows it down to', () => {
    expect(show(['Robot', 'Medic', 'Starter', 'Melee', 'Slow'])).toEqual([
      'Robot+Medic: Lancet-2 1',
      'Robot+Melee: Castle-3 1, CONFESS-47 1, Friston-3 1, THRM-EX 1',
      expect.stringMatching(/^Robot: /),
    ])
  })
  it('knows a robot can come without the Robot tag', () => {
    expect(show(['Elemental', 'Medic'])).toEqual(['Elemental: PhonoR-0 1'])
    expect(show(['Robot', 'Elemental'])[0]).toBe('Elemental: PhonoR-0 1') // Robot adds nothing to it
  })
  it('lists a robot or a 4★ after the sure ones, but nothing that can give 2★ or 3★', () => {
    expect(show(['Nuker', 'Elemental', 'Guard'])).toEqual(['Elemental: PhonoR-0 1', 'Nuker: THRM-EX 1, Cutter 4'])
    expect(show(['Medic', 'Guard', 'Healing'])).toEqual([])
  })
  it('ignores the special tags', () => {
    expect(show(['Top Operator', 'Senior Operator', 'Elemental'])).toEqual(['Elemental: PhonoR-0 1'])
  })
})

describe('readTimer', () => {
  it('reads the time, whatever the colons look like', () => {
    expect(readTimer(cfg, '01 : 00 : 00')).toBe('1:00')
    expect(readTimer(cfg, '04 - 20 : 00')).toBe('4:20')
    expect(readTimer(cfg, '09:00:00')).toBe('9:00')
  })
  it("doesn't accept times the game can't show", () => {
    for (const text of ['', '09 : 00', '00 : 50 : 00', '09 : 10 : 00', '03 : 55 : 00', '03 : 70 : 00', '13 : 00 : 00', '01 : 00 : 08']) expect(readTimer(cfg, text)).toBeNull()
  })
})

describe('checkTimer', () => {
  const both = { combos: true, robots: true }
  it('wants 9:00 for combos', () => {
    expect(checkTimer(cfg, '9:00', both).combos).toBe('right')
    expect(checkTimer(cfg, '1:00', both).combos).toBe('wrong')
    expect(checkTimer(cfg, '8:50', both).combos).toBe('wrong')
  })
  it('takes 3:50 as meant for a robot, if one is listed', () => {
    expect(checkTimer(cfg, '3:50', both)).toEqual({ combos: 'other', robots: 'right' })
    expect(checkTimer(cfg, '3:50', { combos: true, robots: false }).combos).toBe('wrong')
  })
  it('wants 3:50 when only robots are listed', () => {
    expect(checkTimer(cfg, '9:00', { combos: false, robots: true }).robots).toBe('wrong')
    expect(checkTimer(cfg, '1:00', { combos: false, robots: true }).robots).toBe('wrong')
    expect(checkTimer(cfg, '9:00', both).robots).toBe('other')
  })
})

describe('nextTimer', () => {
  const after = (...reads: (string | null)[]) => reads.reduce((m, r) => nextTimer(m, r), { misses: 0 } as TimerMemory).shown
  it('takes a time once it was read twice in a row', () => {
    expect(after('1:00')).toBeUndefined()
    expect(after('1:00', '1:00')).toBe('1:00')
    expect(after('1:00', '1:00', '9:00')).toBe('1:00')
    expect(after('1:00', '1:00', '9:00', '9:00')).toBe('9:00')
  })
  it('sits out odd readings and a few misses', () => {
    expect(after('9:00', '9:00', '7:00', '9:00')).toBe('9:00')
    expect(after('9:00', '9:00', null, null, null, '9:00', null)).toBe('9:00')
    expect(after('9:00', '9:00', null, null, null, null)).toBeNull()
  })
})

describe('bestPicked', () => {
  const list = goodCombos(cfg, ['Top Operator', 'Sniper', 'Slow', 'Specialist', 'Support'])
  const best = (...picked: string[]) => bestPicked(list, picked).map((c) => c.tags.join('+'))
  it('leaves out combos that are part of another', () => {
    expect(best('Top Operator', 'Sniper')).toEqual(['Top Operator+Sniper'])
    expect(best('Top Operator')).toEqual(['Top Operator'])
    expect(best('Specialist', 'Slow')).toEqual(['Slow+Specialist'])
  })
  it('takes several when the picks only fit in separate combos', () => {
    expect(best('Slow', 'Sniper', 'Specialist')).toEqual(['Slow+Specialist', 'Sniper+Slow'])
  })
  it('takes none while a combo is only half picked', () => {
    expect(best('Slow')).toEqual([])
    expect(best()).toEqual([])
  })
})
