import { describe, expect, it } from 'vitest'
import type { EventsConfig, EventSection, GameEvent } from '../games/events/types'
import { compareNames, dropOld, findDuplicates, keepSeparate, likelyToReturn, mergeDuplicate, parseTimeLeft, withCustom, type CustomEvent, type Repeat } from './customevents'
import { cardParts, cardRows, endingRows, openRows } from './eventcards'
import { eventSections, markEvent, type EventMark } from './events'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const now = Date.parse('2030-03-10T12:00:00Z')
const inDays = (d: number) => new Date(now + d * DAY).toISOString()
const ev = (name: string, days: number, section: EventSection = 'limited', more: Partial<GameEvent> = {}): GameEvent => ({ name, section, start: inDays(-10), end: inDays(days), ...more })
const IDS: EventSection[] = ['limited', 'endgame', 'weekly', 'seasonal', 'login', 'web']
const cfg = (list: GameEvent[] = [], resets: EventsConfig['resets'] = []): EventsConfig => ({ sections: IDS.map((id) => ({ id, name: id })), serverOffset: -5, patchTime: 'T06:00:00+08:00', resets, source: { name: '', url: '' }, list })
const mine = (more: Partial<CustomEvent> = {}): CustomEvent => ({ id: 'a', name: 'Mine', overview: true, start: inDays(0), end: inDays(5), ...more })
const versions: [string, string][] = [['1.0', '2030-01-01'], ['1.1', '2030-02-12'], ['1.2', '2030-03-26']]

const show = (c: EventsConfig, customs: CustomEvent[], when = now, marks: EventMark[] = []) =>
  eventSections(withCustom({ cfg: c, versions }, customs, when), when, marks).flatMap((s) => s.events.map((e) => ({ ...e, in: s.id })))
const one = (more: Partial<CustomEvent>, when = now, c = cfg()) => show(c, [mine(more)], when).find((e) => e.custom)
const every = (days: number): Repeat => ({ kind: 'days', days })

describe('where entries go', () => {
  it('puts untagged ones in their own section, right after limited events', () => {
    const c = withCustom({ cfg: cfg() }, [mine()], now)
    expect(c.sections.slice(0, 3).map((s) => s.id)).toEqual(['limited', 'custom', 'endgame'])
    expect(one({})).toMatchObject({ in: 'custom', status: 'live', end: inDays(5) })
  })
  it('sorts tagged ones in with the others by end', () => {
    expect(show(cfg([ev('A', 3), ev('B', 9)]), [mine({ section: 'limited' })]).map((e) => e.name)).toEqual(['A', 'Mine', 'B'])
  })
  it('falls back to its own section if the game has no such section', () => {
    expect(one({ section: 'minor' })!.in).toBe('custom')
  })
  it('goes below the ones ordered by importance', () => {
    expect(show(cfg([ev('Main', 30, 'seasonal', { order: 1 })]), [mine({ section: 'seasonal' })]).map((e) => e.name)).toEqual(['Main', 'Mine'])
  })
  it('is gone after its end', () => {
    expect(one({}, now + 5 * DAY)).toBeUndefined()
  })
  it('leaves the list alone without entries', () => {
    const c = cfg()
    expect(withCustom({ cfg: c }, [], now)).toBe(c)
  })
})

describe('repeats', () => {
  it('starts over every so many days', () => {
    expect(one({ repeat: every(7) })).toMatchObject({ start: inDays(-2), end: inDays(5), resets: true })
    expect(one({ repeat: every(7) }, now + 5 * DAY)).toMatchObject({ start: inDays(5), end: inDays(12) })
    expect(one({ repeat: every(7) }, now + 20 * DAY)!.end).toBe(inDays(26))
  })
  it('waits for a first end that is further away than one round', () => {
    expect(one({ repeat: every(2) })).toMatchObject({ start: inDays(0), end: inDays(5) })
  })
  it('warns later for short ones', () => {
    const daily = { end: inDays(0.5), repeat: every(1) }
    expect(one(daily)!.status).toBe('live')
    expect(one(daily, now + 7 * HOUR)!.status).toBe('soon')
    expect(one(daily, now + 11 * HOUR)!.status).toBe('last')
  })
  it('starts over every month, on the last day where there is no 31st', () => {
    const monthly = { end: '2030-03-31T09:00:00.000Z', repeat: { kind: 'month' } as Repeat }
    expect(one(monthly)!.end).toBe('2030-03-31T09:00:00.000Z')
    expect(one(monthly, Date.parse('2030-04-02T00:00:00Z'))).toMatchObject({ start: '2030-03-31T09:00:00.000Z', end: '2030-04-30T09:00:00.000Z' })
    expect(one(monthly, Date.parse('2031-02-10T00:00:00Z'))).toMatchObject({ start: '2031-01-31T09:00:00.000Z', end: '2031-02-28T09:00:00.000Z' })
  })
  it('starts over every patch, with an estimate while the next one is unknown', () => {
    const patch = { end: undefined, repeat: { kind: 'patch' } as Repeat }
    expect(one(patch)).toMatchObject({ start: '2030-02-11T22:00:00.000Z', end: '2030-03-25T22:00:00.000Z' })
    expect(one(patch)!.custom!.estimated).toBeFalsy()
    const later = one(patch, now + 30 * DAY)!
    expect(later).toMatchObject({ start: '2030-03-25T22:00:00.000Z', end: '2030-05-06T22:00:00.000Z', custom: { estimated: true } })
    expect(one(patch, now + 70 * DAY)!.end).toBeUndefined()
  })
  it('follows another event, and is away while that is', () => {
    const tied = { end: undefined, repeat: { kind: 'event' } as Repeat, link: { section: 'endgame' as const, name: 'Tower: May', series: 'Tower', start: inDays(-50) } }
    const tower = ev('Tower: June', 12, 'endgame', { series: 'Tower' })
    expect(one(tied, now, cfg([tower]))).toMatchObject({ start: tower.start, end: tower.end })
    expect(one(tied, now, cfg([ev('Other', 12, 'endgame')]))).toBeUndefined()
    const next = ev('Tower: July', 50, 'endgame', { series: 'Tower', start: inDays(12) })
    expect(one(tied, now, cfg([next, tower]))!.end).toBe(tower.end)
    expect(one(tied, now, cfg([next]))!.status).toBe('upcoming')
  })
  it('follows a reset, right below it', () => {
    const week = (name: string, order: number) => ({ name, section: 'weekly' as const, days: 7, from: inDays(-1), order })
    const tied = mine({ end: undefined, repeat: { kind: 'event' }, link: { section: 'weekly', name: 'Bosses', start: inDays(-1) } })
    const list = show(cfg([], [week('Bosses', 1), week('Bounties', 2)]), [tied])
    expect(list.map((e) => e.name)).toEqual(['Bosses', 'Mine', 'Bounties'])
    expect(list[1]).toMatchObject({ end: inDays(6), resets: true })
  })
})

describe('belonging to an event', () => {
  const fair = ev('Fair', 8)
  const c = cfg([ev('A', 5), fair, ev('B', 20)])
  const linked = (more: Partial<CustomEvent> = {}) => mine({ end: undefined, link: { section: 'limited', name: 'Fair', start: fair.start, end: fair.end }, ...more })
  const names = (customs: CustomEvent[], when = now, list = c) => show(list, customs, when).map((e) => e.name)
  it('goes right under it, in its section, with its own time or without', () => {
    expect(names([linked({ section: 'web' })])).toEqual(['A', 'Fair', 'Mine', 'B'])
    expect(names([linked({ end: inDays(1) }), linked({ id: 'b', name: 'Second' })])).toEqual(['A', 'Fair', 'Mine', 'Second', 'B'])
    expect(one(linked(), now, c)).toMatchObject({ in: 'limited', start: fair.start, end: fair.end })
    expect(one(linked({ end: inDays(1) }), now, c)!.end).toBe(inDays(1))
  })
  it('stays under it, not under its shop, while the event is done', () => {
    const shop = cfg([ev('A', 5), { ...fair, shop: { name: 'Shop', end: inDays(12) } }, ev('B', 20)])
    const marks = markEvent([], show(shop, [])[1], 'done', now)
    expect(show(shop, [linked()], now, marks).map((e) => e.name)).toEqual(['A', 'Fair', 'Mine', 'Fair', 'B'])
  })
  it('never runs outside the event', () => {
    expect(one(linked({ end: inDays(30) }), now, c)!.end).toBe(fair.end)
    expect(one(linked({ end: inDays(0.5), repeat: every(1) }), now + 7.8 * DAY, c)!.end).toBe(fair.end)
    expect(names([linked({ end: inDays(0.5), repeat: every(1) })], now + 9 * DAY)).toEqual(['B'])
  })
  it('without a repeat, is only for that run', () => {
    const week = cfg([], [{ name: 'Bosses', section: 'weekly', days: 7, from: inDays(-1) }])
    const once = linked({ link: { section: 'weekly', name: 'Bosses', start: inDays(-1), end: inDays(6) } })
    expect(one(once, now, week)).toMatchObject({ end: inDays(6) })
    expect(one(once, now, week)!.resets).toBeFalsy()
    expect(names([once], now + 7 * DAY, week)).toEqual(['Bosses'])
  })
  it('goes on by itself if the event drops off the list early', () => {
    expect(names([linked()], now, cfg())).toEqual(['Mine'])
    expect(names([linked()], now + 9 * DAY, cfg())).toEqual([])
    expect(names([linked({ repeat: { kind: 'event' } })], now, cfg())).toEqual([])
  })
  it('knows what usually comes back', () => {
    const list = show(cfg([fair, ev('Drops', 5, 'endgame'), ev('Ride', 5, 'web', { series: 'Ride' }), ev('Quiz', 5, 'web')]), [])
    expect(list.filter(likelyToReturn).map((e) => e.name)).toEqual(['Drops', 'Ride'])
  })
})

describe('marks', () => {
  it('keeps a mark when renamed, and never shares one with a listed event of the same name', () => {
    const c = cfg([ev('Mine', 5)])
    const marks = markEvent([], one({})!, 'done', now)
    expect(show(c, [mine({ name: 'Renamed' })], now, marks).map((e) => [e.name, e.mark])).toEqual([['Mine', undefined], ['Renamed', 'done']])
    expect(show(c, [mine()], now, markEvent([], show(c, [])[0], 'done', now)).map((e) => e.mark)).toEqual(['done', undefined])
  })
  it('starts fresh every round, daily ones too, but not when the end is corrected a little', () => {
    const daily = mine({ end: inDays(0.5), repeat: every(1) })
    const marks = markEvent([], one(daily)!, 'done', now)
    expect(show(cfg(), [daily], now + 2 * HOUR, marks)[0].mark).toBe('done')
    expect(show(cfg(), [{ ...daily, end: inDays(0.6) }], now, marks)[0].mark).toBe('done')
    expect(show(cfg(), [daily], now + 13 * HOUR, marks)[0].mark).toBeUndefined()
  })
})

describe('on the Overview', () => {
  const rows = (c: EventsConfig, customs: CustomEvent[]) => openRows(withCustom({ cfg: c }, customs, now), now)
  it('shows what the user asked for in any section, and nothing else of theirs', () => {
    const customs = [mine({ section: 'login', end: inDays(20) }), mine({ id: 'b', name: 'Hidden', section: 'limited', overview: false })]
    expect(rows(cfg([ev('Login', 2, 'login')]), customs).map((r) => r.name)).toEqual(['Mine'])
  })
  it("follows the rules of the event it's part of, or not", () => {
    const list = [ev('Login', 2, 'login'), ev('Quiz', 9, 'web'), ev('Invite', 2, 'web', { lowPriority: true }), ev('Tower', 9, 'endgame')]
    const part = (of: number, more: Partial<CustomEvent> = {}) => mine({ end: undefined, overview: 'event', link: { section: list[of].section, name: list[of].name, start: list[of].start }, ...more })
    const has = (c: CustomEvent, marks: EventMark[] = []) => openRows(withCustom({ cfg: cfg(list) }, [c], now), now, marks).some((r) => r.name === 'Mine')
    expect([0, 1, 2, 3].map((i) => has(part(i)))).toEqual([false, false, false, true])
    expect(has(part(1, { end: inDays(2) }))).toBe(true)
    expect(has(part(0, { overview: true }))).toBe(true)
    expect(has(part(3, { overview: false }))).toBe(false)
    // Its own Done, but ignoring the event covers it.
    const tower = show(cfg(list), []).find((e) => e.name === 'Tower')!
    expect(has(part(3), markEvent([], tower, 'done', now))).toBe(true)
    expect(has(part(3), markEvent([], tower, 'ignored', now))).toBe(false)
  })
  it('never cuts them off, and gives untagged ones a part below limited events', () => {
    const many = Array.from({ length: 9 }, (_, i) => ev(`E${i}`, 20 + i))
    const { rows: shown } = cardRows(rows(cfg(many), [mine({ end: inDays(90) })]), now)
    expect(shown.map((r) => r.name)).toContain('Mine')
    expect(cardParts(shown).map((p) => p.id)).toEqual(['events', 'custom'])
  })
  it('only counts them as limited events when tagged so', () => {
    expect(endingRows(rows(cfg(), [mine({ end: inDays(1) }), mine({ id: 'b', name: 'Tagged', section: 'limited', end: inDays(1) })]), now).map((r) => r.name)).toEqual(['Tagged'])
  })
})

describe('compareNames', () => {
  it.each([
    ['Lantern Rite', 'lantern rite!', 'same'],
    ['Autumn Fair', 'Autumn Fair: Lights in the Fog', 'close'],
    ['Lights in the Fgo', 'Lights in the Fog', 'close'],
    ['Tower floor 12', 'Tower', null],
    ['Double Drops 2', 'Double Drops 3', null],
    ['Fishing', 'Cooking Contest', null],
    ['!!', 'Tower', null],
  ])('%s / %s', (a, b, result) => expect(compareNames(a, b)).toBe(result))
})

describe('duplicates', () => {
  const find = (list: GameEvent[], c: Partial<CustomEvent> = {}, marks: EventMark[] = []) => findDuplicates({ cfg: cfg(list), versions }, [mine({ name: 'Autumn Fair', ...c })], marks, now)
  const fair = ev('Autumn Fair: Lights in the Fog', 6)
  it('finds a listed event that looks the same', () => {
    expect(find([ev('Other', 5), fair]).map((d) => d.event.name)).toEqual([fair.name])
  })
  it('needs the end to agree when the name is only close', () => {
    expect(find([{ ...fair, end: inDays(20) }])).toEqual([])
    expect(find([ev('Autumn Fair', 20)])).toHaveLength(1)
  })
  it('skips a later run, ignored events and entries tied to an event', () => {
    expect(find([ev('Autumn Fair', 30, 'limited', { start: inDays(6) })])).toEqual([])
    expect(find([fair], {}, markEvent([], show(cfg([fair]), [])[0], 'ignored', now))).toEqual([])
    expect(find([fair], { link: { section: 'limited', name: fair.name, start: fair.start } })).toEqual([])
  })
  it("doesn't ask again once kept apart", () => {
    const [d] = find([fair])
    expect(find([fair], keepSeparate(d.custom, d.event))).toEqual([])
  })
  it('merges: one row, with the subtitle, Overview choice and done mark', () => {
    const list = [{ ...fair, section: 'login' as const }]
    const custom = mine({ name: 'Autumn Fair', note: 'Get the hat' })
    const done = markEvent([], show(cfg(), [custom])[0], 'done', now)
    const after = mergeDuplicate(findDuplicates({ cfg: cfg(list) }, [custom], done, now)[0], done, now)
    expect(show(cfg(list), [after.custom], now, after.marks)).toMatchObject([{ name: fair.name, mark: 'done', own: { note: 'Get the hat' } }])
    expect(findDuplicates({ cfg: cfg(list) }, [after.custom], after.marks, now)).toEqual([])
    expect(openRows(withCustom({ cfg: cfg(list) }, [after.custom], now), now)).toHaveLength(1)
    expect(show(cfg(list), [keepSeparate(after.custom, list[0])])).toHaveLength(2)
  })
  it('brings a merged entry back if the event vanishes early, but not after its end', () => {
    const merged = mine({ end: inDays(9), merged: { name: fair.name, section: 'limited', start: fair.start, end: fair.end } })
    expect(show(cfg(), [merged])).toHaveLength(1)
    expect(show(cfg(), [merged], now + 7 * DAY)).toEqual([])
  })
  it('merges a repeating entry into a reset for every round', () => {
    const c = cfg([], [{ name: 'Bosses', section: 'weekly', days: 7, from: inDays(-1) }])
    const custom = mine({ name: 'bosses', end: inDays(6), repeat: every(7) })
    const after = mergeDuplicate(findDuplicates({ cfg: c }, [custom], [], now)[0], [], now).custom
    expect(show(c, [after], now + 30 * DAY)).toMatchObject([{ name: 'Bosses', own: { id: 'a' } }])
  })
})

it('drops entries that ended over a month ago, but no repeating ones', () => {
  const list = [mine(), mine({ id: 'b', repeat: every(7) })]
  expect(dropOld(list, now + 34 * DAY)).toHaveLength(2)
  expect(dropOld(list, now + 36 * DAY).map((c) => c.id)).toEqual(['b'])
})

describe('an entry that ends with the patch', () => {
  const until = (untilPatch: string, more: Partial<CustomEvent> = {}) => ({ end: undefined, untilPatch, ...more })
  const story = (start: string, end: string) => ev('Quest', 0, 'story', { start, end, stays: true })
  const PATCH_END = '2030-03-25T22:00:00.000Z'
  it("ends when the next version starts, and doesn't come back", () => {
    expect(one(until('1.1'))).toMatchObject({ start: inDays(0), end: PATCH_END })
    expect(one(until('1.1'))).not.toMatchObject({ resets: true })
    expect(one(until('1.1'), Date.parse(PATCH_END))).toBeUndefined()
  })
  it('follows the date when it changes, whatever was known when it was saved', () => {
    expect(one(until('1.1', { end: inDays(3) }))!.end).toBe(PATCH_END)
  })
  it('has an estimate while the next version is unknown, and stays when that has passed', () => {
    const in12 = now + 20 * DAY
    expect(one(until('1.2'), in12)).toMatchObject({ end: '2030-05-06T22:00:00.000Z', custom: { estimated: true } })
    const overdue = one(until('1.2'), now + 60 * DAY)!
    expect(overdue.status).toBe('live')
    expect(overdue.end).toBeUndefined()
  })
  it("goes by the main story's end before an estimate, but not by the next patch's", () => {
    const c = cfg([story('2030-03-26T00:00:00Z', '2030-05-01T21:59:59Z')])
    const shown = one(until('1.2'), now + 20 * DAY, c)!
    expect(shown).toMatchObject({ end: '2030-05-01T21:59:59.000Z' })
    expect(shown.custom!.estimated).toBeFalsy()
    const next = cfg([story('2030-05-02T00:00:00Z', '2030-06-12T21:59:59Z')])
    expect(one(until('1.2'), now + 20 * DAY, next)!.custom!.estimated).toBe(true)
  })
  it('ends with its event if that is first', () => {
    const link = (e: GameEvent) => ({ link: { section: e.section, name: e.name, start: e.start, end: e.end } })
    const [short, long] = [ev('Short', 4), ev('Long', 40)]
    expect(one(until('1.1', link(short)), now, cfg([short]))!.end).toBe(short.end)
    expect(one(until('1.1', link(long)), now, cfg([long]))!.end).toBe(PATCH_END)
  })
})

describe('parseTimeLeft', () => {
  it.each([
    ['12d 4h', 12 * DAY + 4 * HOUR],
    ['12d4h', 12 * DAY + 4 * HOUR],
    ['5 hours, 20 min', 5 * HOUR + 20 * 60_000],
    ['1w', 7 * DAY],
    ['3', 3 * DAY],
    ['', null],
    ['0', null],
    ['0d', null],
    ['soon', null],
    ['3 dogs', null],
    ['4h left', null],
  ])('%s', (text, ms) => expect(parseTimeLeft(text)).toBe(ms))
})
