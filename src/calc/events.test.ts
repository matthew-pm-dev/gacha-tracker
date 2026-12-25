import { describe, expect, it } from 'vitest'
import type { EventsConfig, GameEvent } from '../games/events/types'
import { currentSeason, eventSections, eventStatus, formatTimeLeft, markEvent, type EventMark } from './events'

const at = (s: string) => Date.parse(s)
const ev = (name: string, start: string, end?: string, more: Partial<GameEvent> = {}): GameEvent => ({ name, section: 'limited', start, end, ...more })

describe('eventStatus', () => {
  const e = ev('A', '2030-03-01T10:00:00-05:00', '2030-03-11T03:59:59-05:00')
  it('follows the clock', () => {
    expect(eventStatus(e, at('2030-03-01T14:59:59Z'))).toBe('upcoming')
    expect(eventStatus(e, at('2030-03-01T15:00:00Z'))).toBe('live')
    expect(eventStatus(e, at('2030-03-08T08:59:58Z'))).toBe('live')
    expect(eventStatus(e, at('2030-03-08T08:59:59Z'))).toBe('soon')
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

describe('eventSections', () => {
  const now = at('2030-03-05T00:00:00Z')
  const cfg: EventsConfig = {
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
    expect(sections.map((s) => s.id)).toEqual(['limited', 'endgame', 'resin', 'longterm', 'web'])
    expect(names('resin')).toEqual([])
  })
  it('puts running events first and drops finished ones', () => {
    expect(names('limited')).toEqual(['Ends first', 'Ends last', 'Open end', 'Next', 'Later'])
  })
  it('puts invite events under the other web events, even when they end sooner', () => {
    expect(names('web')).toEqual(['Story', 'Invite'])
  })
  it('adds the monthly resets', () => {
    expect(names('endgame')).toEqual(['Tower'])
  })
})

describe('marks', () => {
  const now = at('2030-03-05T00:00:00Z')
  const a = ev('A', '2030-03-01T00:00:00Z', '2030-03-07T00:00:00Z')
  const b = ev('B', '2030-03-01T00:00:00Z', '2030-03-09T00:00:00Z')
  const c = ev('C', '2030-03-01T00:00:00Z', '2030-03-11T00:00:00Z')
  const cfg = (list: GameEvent[]): EventsConfig => ({ serverOffset: -5, resets: [{ name: 'Tower', day: 16, hour: 4 }], source: { name: '', url: '' }, list })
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
  it('clears done end game modes when they reset, but keeps ignoring them', () => {
    const tower = eventSections(cfg([]), now).find((s) => s.id === 'endgame')!.events[0]
    const next = at('2030-03-20T00:00:00Z')
    expect(shown([], markEvent([], tower, 'done', now), now, 'endgame')).toEqual([['Tower', 'done']])
    expect(shown([], markEvent([], tower, 'done', now), next, 'endgame')).toEqual([['Tower', undefined]])
    const ignored = markEvent([], tower, 'ignored', now)
    expect(shown([], ignored, next, 'endgame')).toEqual([['Tower', 'ignored']])
    expect(markEvent(ignored, eventSections(cfg([]), next)[1].events[0], null, next)).toEqual([])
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
