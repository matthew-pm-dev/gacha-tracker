import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../../src/games/events/types.ts'
import { activityKind, gameEvents, gameTime, keepWikiEvents, noticePeriod, sameEvent, wikiKind, wikiOnly, wikiRows, type Activity, type GameData } from './arknights.ts'

const s = (iso: string) => Date.parse(iso) / 1000
const NOW = Date.parse('2030-03-10T12:00:00Z')
const activity = (more: Partial<Activity>): Activity => ({
  type: 'TYPE_ACT9D0', displayType: 'SIDESTORY', name: 'Sand Castle', templateShopId: 'shop', isReplicate: false,
  startTime: s('2030-03-01T11:00:00Z'), endTime: s('2030-03-15T10:59:59Z'), rewardEndTime: s('2030-03-22T10:59:59Z'), ...more,
})
const data = (more: Partial<GameData>): GameData => ({ activities: {}, contracts: {}, supplies: {}, stages: {}, annihilation: [], strategies: {}, banners: [], freePulls: [], ...more })
const event = (more: Partial<GameEvent>): GameEvent => ({ name: 'Sand Castle', section: 'limited', start: '2030-03-01T04:00:00-07:00', end: '2030-03-15T03:59:59-07:00', ...more })

describe("the game's data", () => {
  it("puts times on the server's clock", () => expect(gameTime(s('2030-01-01T02:00:00Z'))).toBe('2029-12-31T19:00:00-07:00'))

  it('sorts by kind', () => {
    const kind = (type: string, displayType = 'NONE', isReplicate = false) => activityKind({ type, displayType, isReplicate })
    expect(kind('TYPE_ACT9D0', 'SIDESTORY')).toEqual({ section: 'limited', tag: 'Side story' })
    expect(kind('TYPE_ACT42SIDE', 'NONE', true)).toEqual({ section: 'limited', tag: 'Rerun' })
    expect(kind('TYPE_MAINSS')).toEqual({ section: 'limited', tag: 'Main story' })
    expect(kind('MINISTORY', 'MINISTORY')).toEqual({ section: 'limited', tag: 'Mini story' })
    for (const t of ['CHECKIN_ONLY', 'PRAY_ONLY', 'SWITCH_ONLY', 'GRID_GACHA_V2']) expect(kind(t)).toEqual({ section: 'login' })
    for (const t of ['BOSS_RUSH', 'VEC_BREAK_V2', 'AUTOCHESS_SEASON', 'MULTIPLAY_V3', 'COLLECTION']) expect(kind(t)).toEqual({ section: 'modes' })
    expect(kind('CHECKIN_ACCESS')).toHaveProperty('hidden')
    expect(kind('SOMETHING_NEW')).toEqual({ section: 'modes', unknown: 'SOMETHING_NEW' })
  })

  it('reads a rerun with its shop', () => {
    const { events } = gameEvents(data({ activities: { a: activity({ name: 'Sand Castle - Rerun', isReplicate: true }) } }), NOW)
    expect(events).toEqual([event({ tag: 'Rerun', shop: { name: 'Event shop', end: '2030-03-22T03:59:59-07:00' } })])
  })

  it('keeps an event until its shop closes', () => {
    const at = (time: string) => gameEvents(data({ activities: { a: activity({}) } }), Date.parse(time)).events.length
    expect(at('2030-03-20T00:00:00Z')).toBe(1)
    expect(at('2030-03-23T00:00:00Z')).toBe(0)
  })

  it('reports a new kind, but shows it', () => {
    const r = gameEvents(data({ activities: { a: activity({ type: 'NEW', displayType: 'NONE' }) } }), NOW)
    expect(r.events).toHaveLength(1)
    expect(r.problems).toHaveLength(1)
  })

  it('adds what the event list leaves out', () => {
    const period = { startTs: s('2030-03-01T11:00:00Z'), endTs: s('2030-03-15T10:59:59Z') }
    const times = { startTime: period.startTs, endTime: period.endTs }
    const { events } = gameEvents(
      data({
        contracts: { c: { ...period, name: 'Battleplan Test' } },
        supplies: { 1: times },
        annihilation: [{ ...period, stageId: 'camp' }],
        stages: { camp: { name: 'Test Town' } },
        banners: [{ gachaPoolId: 'p', gachaPoolName: 'Test Banner' }],
        freePulls: [{ poolId: 'p', openTime: period.startTs, endTime: period.endTs, freeCount: 1 }],
      }),
      NOW,
    )
    expect(events.map((e) => [e.name, e.section])).toEqual([
      ['Contingency Contract: Battleplan Test', 'modes'],
      ['All supply stages open', 'resin'],
      ['Free daily pull: Test Banner', 'login'],
      ['Annihilation: rotating map', 'seasonal'],
    ])
    expect(events[3].reward).toBe('Test Town')
  })

  it("shows the newest Integrated Strategies theme's month", () => {
    const updates = [
      { topicUpdateTime: -62135571600, topicEndTime: s('2030-04-01T11:00:00Z') },
      { topicUpdateTime: s('2030-04-01T11:00:00Z'), topicEndTime: s('2030-05-01T11:00:00Z') },
    ]
    const strategies = { old: { name: 'Old', startTime: s('2029-01-01T11:00:00Z'), updates }, new: { name: 'New', startTime: s('2030-03-05T11:00:00Z'), updates } }
    const at = (time: string) => gameEvents(data({ strategies }), Date.parse(time)).events.map((e) => [e.reward, e.start])
    expect(at('2030-03-10T00:00:00Z')).toEqual([['Monthly squad and contracts: New', '2030-03-05T04:00:00-07:00']])
    expect(at('2030-04-10T00:00:00Z')).toEqual([['Monthly squad and contracts: New', '2030-04-01T04:00:00-07:00']])
    expect(at('2030-06-01T00:00:00Z')).toEqual([])
  })
})

describe('the wiki', () => {
  it('reads the table, without events that have no global date', () => {
    const text = `{{Onup events head}}
{{Onup events cell
|name = Sand Castle Rerun
|type = rerun
|cnstart = 2029/09/01
|globalstart = 2030/03/20 04:00:00
|globalend = 2030/03/30 03:59:59}}
{{Onup events cell
|name = Only CN
|cnstart = 2030/01/01<!--
|globalstart = 2030/06/01-->}}`
    expect(wikiRows(text)).toEqual([{ name: 'Sand Castle Rerun', type: 'rerun', start: '2030-03-20T04:00:00-07:00', end: '2030-03-30T03:59:59-07:00' }])
  })

  it('knows an event under another name', () => {
    const row = (name: string, start = '2030-03-01T08:00:00-07:00') => ({ name, start })
    expect(sameEvent(row('Sand Castle Rerun'), event({}))).toBe(true)
    expect(sameEvent(row('Friendship and Sand'), event({ name: 'Friendship Sign-In Event' }))).toBe(true)
    expect(sameEvent(row('Contingency Contract Test'), event({ name: 'Contingency Contract: Battleplan Test' }))).toBe(true)
    // Only a common word, or another run.
    expect(sameEvent(row('Other Sign-In Event'), event({ name: 'Friendship Sign-In Event' }))).toBe(false)
    expect(sameEvent(row('Sand Castle', '2030-09-01T08:00:00-07:00'), event({}))).toBe(false)
  })

  it('sorts by kind, or by the page when it has none', () => {
    const kind = (type: string, name = 'X', page = '') => wikiKind({ type, name, start: '' }, page)
    expect(kind('side story, carnival')).toEqual({ section: 'limited', tag: 'Side story' })
    expect(kind('rerun')).toEqual({ section: 'limited', tag: 'Rerun' })
    expect(kind('story collection')).toEqual({ section: 'limited', tag: 'Mini story' })
    expect(kind('', 'Contingency Contract Test')).toEqual({ section: 'modes' })
    expect(kind('crossover')).toEqual({ section: 'login' })
    expect(kind('', 'X', '==Login event==')).toEqual({ section: 'login' })
    expect(kind('', 'X', 'is a webpage event')).toEqual({ section: 'web' })
    expect(kind('')).toHaveProperty('unknown')
  })

  it("adds only what the game's data lacks", () => {
    const rows = [
      { name: 'Sand Castle', type: 'side story', start: '2030-03-01T08:00:00-07:00', end: '2030-03-15T03:59:59-07:00' },
      { name: 'Snow Castle Rerun', type: 'rerun', start: '2030-04-01T04:00:00-07:00', end: '2030-04-11T03:59:59-07:00' },
      { name: 'Past', type: 'side story', start: '2030-02-01T04:00:00-07:00', end: '2030-02-11T03:59:59-07:00' },
    ]
    expect(wikiOnly(rows, [event({})], {}, NOW).events).toEqual([{ name: 'Snow Castle', section: 'limited', start: rows[1].start, end: rows[1].end, tag: 'Rerun' }])
  })

  it("keeps upcoming events when it can't be read", () => {
    const coming = event({ name: 'Snow Castle', start: '2030-04-01T04:00:00-07:00', end: '2030-04-11T03:59:59-07:00' })
    expect(keepWikiEvents([event({}), coming], [event({})], NOW)).toEqual([coming])
  })
})

it("reads an official notice's dates", () => {
  expect(noticePeriod('<p><b>DURATION:</b> December 23, 2029, 05:30 – January 2, 2030, 03:59 (UTC-7)</p>')).toEqual({ start: '2029-12-23T05:30:00-07:00', end: '2030-01-02T03:59:59-07:00' })
  expect(noticePeriod('nothing here')).toBeUndefined()
})
