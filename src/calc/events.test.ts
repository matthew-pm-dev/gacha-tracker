import { describe, expect, it } from 'vitest'
import type { EventsConfig, GameEvent } from '../games/events/types'
import { closes, correctCount, currentRound, currentSeason, eventSections, eventStatus, formatTimeLeft, markEvent, phaseOf, taskProgress, taskSeries, weeklyRound, withPlaces, type EventMark } from './events'

const SECTIONS: EventsConfig['sections'] = (['limited', 'endgame', 'weekly', 'resin', 'web'] as const).map((id) => ({ id, name: id }))
const at = (s: string) => Date.parse(s)
const ev = (name: string, start: string, end?: string, more: Partial<GameEvent> = {}): GameEvent => ({ name, section: 'limited', start, end, ...more })

describe('eventStatus', () => {
  const e = ev('A', '2030-03-01T10:00:00-05:00', '2030-03-11T03:59:59-05:00')
  it('follows the clock', () => {
    expect(eventStatus(e, at('2030-03-01T14:59:59Z'))).toBe('upcoming')
    expect(eventStatus(e, at('2030-03-01T15:00:00Z'))).toBe('live')
    expect(eventStatus(e, at('2030-03-08T08:59:58Z'))).toBe('live')
    expect(eventStatus(e, at('2030-03-08T08:59:59Z'))).toBe('soon')
    expect(eventStatus(e, at('2030-03-10T08:59:58Z'))).toBe('soon')
    expect(eventStatus(e, at('2030-03-10T08:59:59Z'))).toBe('last')
    expect(eventStatus(e, at('2030-03-11T08:59:59Z'))).toBe('over')
  })
  it('stays live while the end is unknown', () => {
    expect(eventStatus(ev('B', '2030-03-01T10:00:00-05:00'), at('2031-01-01T00:00:00Z'))).toBe('live')
  })
})

describe('currentSeason', () => {
  it('starts at the reset hour on the server clock', () => {
    // 04:00 at UTC-5 is 09:00 UTC.
    expect(currentSeason(16, 4, -5, at('2030-03-16T08:59:59Z'))).toEqual({ start: '2030-02-16T09:00:00.000Z', end: '2030-03-16T09:00:00.000Z' })
    expect(currentSeason(16, 4, -5, at('2030-03-16T09:00:00Z'))).toEqual({ start: '2030-03-16T09:00:00.000Z', end: '2030-04-16T09:00:00.000Z' })
  })
  it('crosses the year, both ways', () => {
    expect(currentSeason(16, 4, -5, at('2030-12-20T00:00:00Z')).end).toBe('2031-01-16T09:00:00.000Z')
    expect(currentSeason(16, 4, -5, at('2031-01-05T00:00:00Z')).start).toBe('2030-12-16T09:00:00.000Z')
    // Already January in UTC, still December on the server.
    expect(currentSeason(1, 4, -5, at('2031-01-01T02:00:00Z')).end).toBe('2031-01-01T09:00:00.000Z')
  })
})

describe('currentRound', () => {
  const week = { days: 7, from: '2030-03-04T04:00:00-05:00' }
  const edge = at('2030-03-11T09:00:00Z')
  it('starts over on time, before and after the given round', () => {
    expect(currentRound(week, edge - 1)).toEqual({ start: '2030-03-04T09:00:00.000Z', end: '2030-03-11T09:00:00.000Z', resets: true })
    expect(currentRound(week, edge)!.start).toBe('2030-03-11T09:00:00.000Z')
    expect(currentRound(week, at('2030-02-27T00:00:00Z'))!.end).toBe('2030-03-04T09:00:00.000Z')
  })
  it('follows a moved reset, and is on schedule again after it', () => {
    const moved = { ...week, moved: [{ name: '', from: '2030-03-11T09:00:00Z', to: '2030-03-09T09:00:00Z' }] }
    expect(currentRound(moved, at('2030-03-08T00:00:00Z'))).toMatchObject({ start: '2030-03-04T09:00:00.000Z', end: '2030-03-09T09:00:00.000Z' })
    expect(currentRound(moved, at('2030-03-10T00:00:00Z'))).toMatchObject({ start: '2030-03-09T09:00:00.000Z', end: '2030-03-18T09:00:00.000Z' })
    const late = { ...week, moved: [{ name: '', from: '2030-03-11T09:00:00Z', to: '2030-03-12T09:00:00Z' }] }
    expect(currentRound(late, at('2030-03-12T00:00:00Z'))).toMatchObject({ start: '2030-03-04T09:00:00.000Z', end: '2030-03-12T09:00:00.000Z' })
  })
  it('stops with its period, cutting the last round short', () => {
    const season = { ...week, within: { start: '2030-03-06T00:00:00Z', end: '2030-03-13T00:00:00Z' } }
    expect(currentRound(season, at('2030-03-05T00:00:00Z'))).toBeNull()
    expect(currentRound(season, at('2030-03-07T00:00:00Z'))!.resets).toBe(true)
    expect(currentRound(season, at('2030-03-12T00:00:00Z'))).toEqual({ start: '2030-03-11T09:00:00.000Z', end: '2030-03-13T00:00:00Z', resets: false })
    expect(currentRound(season, at('2030-03-13T00:00:00Z'))).toBeNull()
  })
})

describe('eventSections', () => {
  it('lists only the next of several rounds that follow each other', () => {
    const round = (name: string, from: number, more: Partial<GameEvent> = {}) => ev(name, `2030-03-0${from}T00:00:00Z`, `2030-03-0${from + 1}T00:00:00Z`, { series: 'Mode', nextOnly: true, ...more })
    const list = [round('I', 1), round('II', 2), round('III', 3), round('IV', 4), round('Other', 5, { series: 'Another mode' }), round('Plain', 6, { nextOnly: undefined })]
    const shown = (now: string) => eventSections({ sections: SECTIONS, serverOffset: -5, resets: [], source: { name: '', url: '' }, list }, at(now)).flatMap((s) => s.events.map((e) => e.name))
    expect(shown('2030-03-02T12:00:00Z')).toEqual(['II', 'III', 'Other', 'Plain'])
    expect(shown('2030-03-04T12:00:00Z')).toEqual(['IV', 'Other', 'Plain'])
  })
  const now = at('2030-03-05T00:00:00Z')
  const cfg: EventsConfig = {
    sections: SECTIONS,
    serverOffset: -5,
    resets: [{ name: 'Tower', day: 16, hour: 4 }],
    source: { name: '', url: '' },
    list: [
      ev('Later', '2030-03-20T00:00:00Z', '2030-03-30T00:00:00Z'),
      ev('Next', '2030-03-10T00:00:00Z', '2030-03-30T00:00:00Z'),
      ev('Open end', '2030-03-01T00:00:00Z'),
      ev('Ends last', '2030-03-01T00:00:00Z', '2030-03-29T00:00:00Z'),
      ev('Ends first', '2030-03-01T00:00:00Z', '2030-03-07T00:00:00Z'),
      ev('Gone', '2030-02-01T00:00:00Z', '2030-03-01T00:00:00Z'),
      ev('Invite', '2030-03-01T00:00:00Z', '2030-03-06T00:00:00Z', { section: 'web', lowPriority: true }),
      ev('Story', '2030-03-08T00:00:00Z', '2030-03-20T00:00:00Z', { section: 'web' }),
    ],
  }
  const sections = eventSections(cfg, now)
  const names = (id: string) => sections.find((s) => s.id === id)!.events.map((e) => e.name)
  it('keeps the sections in order, empty ones too', () => {
    expect(sections.map((s) => s.id)).toEqual(['limited', 'endgame', 'weekly', 'resin', 'web'])
    expect(names('resin')).toEqual([])
  })
  it('puts running events first and drops finished ones', () => {
    expect(names('limited')).toEqual(['Ends first', 'Ends last', 'Open end', 'Next', 'Later'])
  })
  it('puts invite events under the other web events, even when they end sooner', () => {
    expect(names('web')).toEqual(['Story', 'Invite'])
  })
  it('orders by importance where that is given', () => {
    const list = [ev('Second', '2030-03-01T00:00:00Z', '2030-03-06T00:00:00Z', { section: 'weekly', order: 2 }), ev('First', '2030-03-01T00:00:00Z', '2030-03-30T00:00:00Z', { section: 'weekly', order: 1 })]
    const weekly = eventSections({ ...cfg, list }, now).find((s) => s.id === 'weekly')!
    expect(weekly.events.map((e) => e.name)).toEqual(['First', 'Second'])
  })
  it('puts a monthly reset where it says', () => {
    const cfg: EventsConfig = { sections: [{ id: 'seasonal', name: 'Monthly' }], serverOffset: -7, resets: [{ name: 'Shop', section: 'seasonal', day: 1, hour: 4, reward: 'Permits' }], source: { name: '', url: '' }, list: [] }
    const [row] = eventSections(cfg, Date.parse('2030-03-10T00:00:00Z'))[0].events
    expect(row).toMatchObject({ name: 'Shop', reward: 'Permits', resets: true, end: '2030-04-01T11:00:00.000Z' })
  })

  it('adds the monthly resets', () => {
    expect(names('endgame')).toEqual(['Tower'])
  })
})

describe('one task a week', () => {
  const FIRST = at('2030-03-04T09:00:00Z')
  const week = (n: number) => new Date(FIRST + (n - 1) * 7 * 86_400_000).toISOString()
  const parts = [{ name: 'I', from: week(1), tasks: 3 }]
  const cfg: EventsConfig = { sections: SECTIONS, serverOffset: -5, resets: [{ name: 'Tasks', section: 'weekly', days: 7, from: week(1), within: { start: '2030-03-06T00:00:00Z' }, parts }], source: { name: '', url: '' }, list: [] }
  /** The row two days into a week. */
  const row = (n: number, marks: EventMark[] = [], c = cfg) => eventSections(c, Date.parse(week(n)) + 2 * 86_400_000, marks).flatMap((s) => s.events)[0]
  const mark = (marks: EventMark[], n: number, m: 'done' | 'ignored' | 'always' | null) => markEvent(marks, row(n, marks), m, Date.parse(week(n)))

  it('takes someone without marks to have kept up, and stops after the last week', () => {
    expect(eventSections(cfg, at('2030-03-05T00:00:00Z')).flatMap((s) => s.events)).toEqual([])
    expect(row(1).progress).toEqual({ part: 'I', tasks: 3, task: 1, done: 0, assumed: true })
    expect(row(3).progress).toMatchObject({ task: 3, done: 2 })
    expect(row(4)).toBeUndefined()
  })
  it('counts a week marked done, and takes that back when undone', () => {
    const marks = mark([], 2, 'done')
    expect(row(2, marks)).toMatchObject({ mark: 'done', progress: { task: 2, done: 2 } })
    expect(row(3, marks)).toMatchObject({ mark: undefined, progress: { task: 3, done: 2 } })
    expect(row(2, mark(marks, 2, null)).progress).toMatchObject({ task: 2, done: 1 })
  })
  it('stays for the rest of the week once the last task is done, then goes for good', () => {
    const marks = mark(mark([], 2, 'done'), 3, 'done')
    expect(row(3, marks)).toMatchObject({ mark: 'done', progress: { task: 3, done: 3 } })
    expect(row(4, marks)).toBeUndefined()
    expect(row(40, marks)).toBeUndefined()
  })
  it('goes on after the last week for someone who missed one', () => {
    const marks = mark(mark([], 1, 'done'), 3, 'done')
    expect(row(3, marks).progress).toMatchObject({ task: 2, done: 2 })
    expect(row(4, marks).progress).toMatchObject({ task: 3, done: 2 })
    expect(row(5, mark(marks, 4, 'done'))).toBeUndefined()
  })
  it("doesn't count an ignored week as done, and drops an always ignored one after the last week", () => {
    expect(row(3, mark([], 2, 'ignored')).progress).toMatchObject({ task: 2, done: 1 })
    const always = mark([], 2, 'always')
    expect(row(3, always).mark).toBe('always')
    expect(row(4, always)).toBeUndefined()
  })
  it('moves on to the next part at the reset, once that is open', () => {
    const two = (from: number) => [...parts, { name: 'II', from: week(from), tasks: 2 }]
    const progress = (from: number, n: number, marks: EventMark[] = []) => taskProgress({ name: 'Tasks', parts: two(from) }, week(n), marks)
    expect(progress(4, 4)).toEqual({ part: 'II', tasks: 2, task: 1, done: 0, assumed: true })
    expect(progress(6, 4)).toBeNull()
    expect(progress(6, 6)).toMatchObject({ part: 'II', task: 1 })
    // One behind: the last task of the first part comes first.
    const behind = mark(mark([], 1, 'done'), 3, 'done')
    expect(progress(4, 4, behind)).toMatchObject({ part: 'I', task: 3 })
  })
  it('goes by what the user said, and counts on from there', () => {
    const at = (n: number, task: number) => withPlaces(cfg, { Tasks: { part: 'I', task, week: week(n) } })
    expect(row(3, [], at(3, 1)).progress).toEqual({ part: 'I', tasks: 3, task: 1, done: 0, assumed: false })
    // Marks from before that don't count, the ones since do.
    const marks = mark(mark([], 2, 'done'), 3, 'done')
    expect(row(3, marks, at(3, 1)).progress).toMatchObject({ task: 1, done: 1 })
    expect(row(4, marks, at(3, 1)).progress).toMatchObject({ task: 2, done: 1 })
    // Long after the last one opened.
    expect(row(30, [], at(30, 2)).progress).toMatchObject({ task: 2, done: 1 })
  })
  it('can be said to be all done, until another part opens', () => {
    const place = { part: 'I', task: 4, week: week(2) }
    expect(row(3, [], withPlaces(cfg, { Tasks: place }))).toBeUndefined()
    const parts2 = [...parts, { name: 'II', from: week(4), tasks: 2 }]
    expect(taskProgress({ name: 'Tasks', parts: parts2, place }, week(3), [])).toBeNull()
    expect(taskProgress({ name: 'Tasks', parts: parts2, place }, week(4), [])).toMatchObject({ part: 'II', task: 1 })
  })
  it('takes a corrected count, and works out if this week is done', () => {
    const two: EventsConfig = { ...cfg, resets: [{ name: 'Tasks', section: 'weekly', days: 7, from: week(1), parts: [...parts, { name: 'II', from: week(4), tasks: 3 }] }] }
    /** The row after a correction in week 5, when the second task of II opens. */
    const fix = (part: string, done: number, marks: EventMark[] = []) => {
      const now = Date.parse(week(5)) + 1000
      const { place, weekDone } = correctCount(taskSeries(two, now, marks)[0], { part, done }, marks.length > 0)
      const after = taskProgress({ name: 'Tasks', parts: [...parts, { name: 'II', from: week(4), tasks: 3 }], place }, week(5), weekDone ? [{ name: 'Tasks', start: week(5), mark: 'done' }] : [])
      return { weekDone, part: after?.part, task: after?.task, done: after?.done }
    }
    const marked: EventMark[] = [{ name: 'Tasks', start: week(5), mark: 'done' }]
    // Counting this week's own task means it's done; one less means it isn't.
    expect(fix('II', 2)).toEqual({ weekDone: true, part: 'II', task: 2, done: 2 })
    expect(fix('II', 1, marked)).toEqual({ weekDone: false, part: 'II', task: 2, done: 1 })
    // Behind, in an earlier part: the next one is still to do this week.
    expect(fix('I', 1)).toEqual({ weekDone: false, part: 'I', task: 2, done: 1 })
    expect(fix('I', 0)).toEqual({ weekDone: false, part: 'I', task: 1, done: 0 })
    // All of a part is the start of the next.
    expect(fix('I', 3)).toEqual({ weekDone: false, part: 'II', task: 1, done: 0 })
    // Nothing changed.
    expect(fix('II', 2, marked)).toEqual({ weekDone: true, part: 'II', task: 2, done: 2 })
  })
  it('is gone once the count says everything is done, for something old', () => {
    const now = Date.parse(week(9)) + 1000
    const [old] = taskSeries(cfg, now, [])
    expect(old).toMatchObject({ old: true, progress: null })
    const all = correctCount(old, { part: 'I', done: 3 }, false)
    expect(taskSeries(withPlaces(cfg, { Tasks: all.place }), now, [])[0].progress).toBeNull()
    const some = correctCount(old, { part: 'I', done: 1 }, false)
    expect(taskSeries(withPlaces(cfg, { Tasks: some.place }), now, [])[0].progress).toMatchObject({ task: 2, done: 1 })
    expect(taskSeries(cfg, Date.parse(week(3)) + 1000, [])[0].old).toBe(false)
  })
  it('lists every series that is out, with nothing left for the finished ones', () => {
    const now = (n: number) => Date.parse(week(n)) + 86_400_000 * 2
    expect(taskSeries(cfg, at('2030-03-05T00:00:00Z'), [])).toEqual([])
    expect(taskSeries(cfg, now(2), [])).toMatchObject([{ name: 'Tasks', week: week(2), progress: { task: 2 } }])
    expect(taskSeries(cfg, now(9), [])).toMatchObject([{ name: 'Tasks', parts: [{ name: 'I' }], progress: null }])
  })
})

describe('a shop that outlives its event', () => {
  const event: GameEvent = { name: 'Contract', section: 'endgame', start: '2030-03-01T00:00:00Z', end: '2030-03-10T00:00:00Z', shop: { name: 'Shop', end: '2030-03-20T00:00:00Z' } }
  const cfg: EventsConfig = { sections: SECTIONS, serverOffset: -5, resets: [], source: { name: '', url: '' }, list: [event] }
  const at = (iso: string) => eventSections(cfg, Date.parse(iso)).flatMap((s) => s.events)[0]
  it("counts down to the event's end, then to the shop's", () => {
    expect(at('2030-03-09T12:00:00Z')).toMatchObject({ status: 'last' })
    expect(closes(at('2030-03-09T12:00:00Z'))).toBe(event.end)
    expect(at('2030-03-12T00:00:00Z')).toMatchObject({ status: 'live', shopOnly: true })
    expect(closes(at('2030-03-12T00:00:00Z'))).toBe('2030-03-20T00:00:00Z')
    expect(at('2030-03-19T12:00:00Z')).toMatchObject({ status: 'last', shopOnly: true })
    expect(at('2030-03-20T00:00:00Z')).toBeUndefined()
  })
  it('gets a row of its own in the shops section once the event is done or over', () => {
    const shops: EventsConfig = { ...cfg, sections: [{ id: 'endgame', name: 'End game', shopTag: 'Tower' }, { id: 'shops', name: 'Shops' }], list: [{ ...event, tag: 'Rerun' }] }
    const where = (iso: string, marks: EventMark[] = []) => eventSections(shops, Date.parse(iso), marks).flatMap((s) => s.events.map((e) => [s.id, e.tag, !!e.shopOnly]))
    const done: EventMark[] = [{ name: event.name, start: event.start, mark: 'done' }]
    expect(where('2030-03-05T00:00:00Z')).toEqual([['endgame', 'Rerun', false]])
    expect(where('2030-03-05T00:00:00Z', done)).toEqual([['endgame', 'Rerun', false], ['shops', 'Tower', true]])
    expect(where('2030-03-12T00:00:00Z')).toEqual([['shops', 'Tower', true]])
    expect(where('2030-03-12T00:00:00Z', done)).toEqual([['shops', 'Tower', true]])
  })
})

describe('marks', () => {
  const now = at('2030-03-05T00:00:00Z')
  const a = ev('A', '2030-03-01T00:00:00Z', '2030-03-07T00:00:00Z')
  const b = ev('B', '2030-03-01T00:00:00Z', '2030-03-09T00:00:00Z')
  const c = ev('C', '2030-03-01T00:00:00Z', '2030-03-11T00:00:00Z')
  const cfg = (list: GameEvent[]): EventsConfig => ({ sections: SECTIONS, serverOffset: -5, resets: [{ name: 'Tower', day: 16, hour: 4 }], source: { name: '', url: '' }, list })
  const shown = (list: GameEvent[], marks: EventMark[], when = now, id = 'limited') =>
    eventSections(cfg(list), when, marks)
      .find((s) => s.id === id)!
      .events.map((e) => [e.name, e.mark])

  it('keeps done and ignored events in place', () => {
    const marks = markEvent(markEvent([], a, 'ignored', now), b, 'done', now)
    expect(shown([a, b, c], marks)).toEqual([['A', 'ignored'], ['B', 'done'], ['C', undefined]])
  })
  it('replaces and clears a mark', () => {
    const done = markEvent(markEvent([], a, 'ignored', now), a, 'done', now)
    expect(done).toEqual([{ name: 'A', start: a.start, mark: 'done' }])
    expect(markEvent(done, a, null, now)).toEqual([])
  })
  it('survives a corrected start date, but not the next run', () => {
    const marks = markEvent([], a, 'done', now)
    expect(shown([{ ...a, start: '2030-03-02T09:00:00Z' }], marks)).toEqual([['A', 'done']])
    expect(shown([{ ...a, start: '2030-04-10T00:00:00Z', end: '2030-04-17T00:00:00Z' }], marks)).toEqual([['A', undefined]])
  })
  it('clears done and ignored modes when they reset, unless always ignored', () => {
    const tower = eventSections(cfg([]), now).find((s) => s.id === 'endgame')!.events[0]
    const next = at('2030-03-20T00:00:00Z')
    expect(shown([], markEvent([], tower, 'done', now), now, 'endgame')).toEqual([['Tower', 'done']])
    expect(shown([], markEvent([], tower, 'done', now), next, 'endgame')).toEqual([['Tower', undefined]])
    expect(shown([], markEvent([], tower, 'ignored', now), next, 'endgame')).toEqual([['Tower', undefined]])
    const ignored = markEvent([], tower, 'always', now)
    expect(shown([], ignored, next, 'endgame')).toEqual([['Tower', 'always']])
    expect(markEvent(ignored, eventSections(cfg([]), next)[1].events[0], null, next)).toEqual([])
  })
  it('ignores a whole series for good, later runs included', () => {
    const weekly = ev('Side: weekly', '2030-03-04T00:00:00Z', '2030-03-11T00:00:00Z', { series: 'Side' })
    const season = ev('Side: season', '2030-03-01T00:00:00Z', '2030-03-20T00:00:00Z', { series: 'Side' })
    const nextWeek = { ...weekly, start: '2030-03-11T00:00:00Z', end: '2030-03-18T00:00:00Z' }
    // Even when one of them was done.
    const marks = markEvent(markEvent([], season, 'done', now), weekly, 'always', now)
    expect(shown([weekly, season], marks)).toEqual([['Side: weekly', 'always'], ['Side: season', 'always']])
    expect(shown([nextWeek], marks)).toEqual([['Side: weekly', 'always']])
    expect(shown([weekly, season], markEvent(marks, season, null, now))).toEqual([['Side: weekly', undefined], ['Side: season', undefined]])
  })
  it('clears a done week when the next one starts', () => {
    const weekly = ev('Chore', '2030-03-04T09:00:00Z', '2030-03-11T09:00:00Z')
    const marks = markEvent([], weekly, 'done', now)
    expect(shown([{ ...weekly, start: '2030-03-11T09:00:00Z', end: '2030-03-18T09:00:00Z' }], marks)).toEqual([['Chore', undefined]])
  })
  it('keeps the phase for this season only', () => {
    const phases = { A: { start: a.start, phase: 4 } }
    expect(phaseOf(phases, a)).toBe(4)
    expect(phaseOf(phases, { ...a, start: '2030-04-12T00:00:00Z' })).toBe(1)
    expect(phaseOf(phases, b)).toBe(1)
  })
  it('forgets marks of events from over a year ago, except modes ignored for good', () => {
    const old: EventMark[] = [
      { name: 'Old', start: '2028-01-01T00:00:00Z', mark: 'done' },
      { name: 'Tower', start: '2028-01-16T09:00:00Z', mark: 'ignored', always: true },
    ]
    expect(markEvent(old, a, 'done', now).map((m) => m.name)).toEqual(['Tower', 'A'])
  })
})

it('formatTimeLeft', () => {
  const m = 60_000
  expect(formatTimeLeft((12 * 1440 + 4 * 60 + 30) * m)).toBe('12d 4h')
  expect(formatTimeLeft(2 * 1440 * m)).toBe('2d')
  expect(formatTimeLeft((5 * 60 + 20) * m)).toBe('5h 20m')
  expect(formatTimeLeft(20 * m)).toBe('20m')
  expect(formatTimeLeft(500)).toBe('1m')
})

describe('modes that close between rounds', () => {
  // Monday to Wednesday, and Friday to Sunday.
  const rounds = [
    { opens: '2030-03-04T15:00:00-05:00', closes: '2030-03-06T21:00:00-05:00' },
    { opens: '2030-03-08T15:00:00-05:00', closes: '2030-03-10T21:00:00-05:00' },
  ]
  const cfg: EventsConfig = { sections: SECTIONS, serverOffset: -5, resets: [{ name: 'Abyss', rounds }], source: { name: '', url: '' }, list: [] }
  const row = (time: string, marks: EventMark[] = []) => eventSections(cfg, at(time), marks).find((s) => s.id === 'endgame')!.events[0]

  it('shows the open round, or the next one while closed', () => {
    expect(weeklyRound(rounds, at('2030-03-05T12:00:00-05:00'))).toEqual({ start: '2030-03-04T20:00:00.000Z', end: '2030-03-07T02:00:00.000Z' })
    expect(weeklyRound(rounds, at('2030-03-06T21:00:00-05:00')).start).toBe('2030-03-08T20:00:00.000Z')
    expect(weeklyRound(rounds, at('2030-03-10T21:00:00-05:00')).start).toBe('2030-03-11T20:00:00.000Z')
    expect(row('2030-03-05T12:00:00-05:00').status).toBe('soon')
    expect(row('2030-03-07T12:00:00-05:00').status).toBe('upcoming')
  })
  it('can turn orange and red later than usual', () => {
    const short: EventsConfig = { ...cfg, resets: [{ name: 'Abyss', rounds, warn: { soon: 36, last: 12 } }] }
    const status = (time: string) => eventSections(short, at(time)).find((s) => s.id === 'endgame')!.events[0].status
    expect(status('2030-03-05T08:59:59-05:00')).toBe('live')
    expect(status('2030-03-05T09:00:00-05:00')).toBe('soon')
    expect(status('2030-03-06T08:59:59-05:00')).toBe('soon')
    expect(status('2030-03-06T09:00:00-05:00')).toBe('last')
  })
  it('works in weeks before and long after the example', () => {
    expect(weeklyRound(rounds, at('2030-02-26T12:00:00-05:00')).end).toBe('2030-02-28T02:00:00.000Z')
    expect(weeklyRound(rounds, at('2031-03-04T12:00:00-05:00')).end).toBe('2031-03-06T02:00:00.000Z')
  })
  it("doesn't carry a mark into the next round, unless it's always", () => {
    const done = markEvent([], row('2030-03-05T12:00:00-05:00'), 'done', at('2030-03-05T12:00:00-05:00'))
    expect(row('2030-03-06T12:00:00-05:00', done).mark).toBe('done')
    expect(row('2030-03-07T12:00:00-05:00', done).mark).toBeUndefined()
    expect(row('2030-03-09T12:00:00-05:00', done).mark).toBeUndefined()
    const always = markEvent([], row('2030-03-05T12:00:00-05:00'), 'always', at('2030-03-05T12:00:00-05:00'))
    expect(row('2030-03-09T12:00:00-05:00', always).mark).toBe('always')
  })
})

it('keeps an event without a date as upcoming, after the dated ones, until the patch ends', () => {
  const list = [ev('A', '2030-03-01T05:00:00-05:00', '2030-04-01T04:00:00-05:00', { startUnknown: true }), ev('B', '2030-03-20T10:00:00-05:00', '2030-04-01T04:00:00-05:00')]
  const cfg: EventsConfig = { sections: SECTIONS, serverOffset: -5, resets: [], source: { name: '', url: '' }, list }
  const names = (time: string) => eventSections(cfg, at(time))[0].events.map((e) => `${e.name} ${e.status}`)
  expect(names('2030-03-10T12:00:00Z')).toEqual(['B upcoming', 'A upcoming'])
  expect(names('2030-04-02T12:00:00Z')).toEqual([])
})
