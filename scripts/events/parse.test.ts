import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../../src/games/events/types.ts'
import { applyNotices, isoTime, listedEvents, nextList, sortEvent } from './parse.ts'

// Made-up events, laid out like the wiki's pages.
const page = (fields: Record<string, string>, body = '', title = fields.name ?? 'Made-Up Event') => ({
  title,
  text: `{{Stub}}\n{{Event\n${Object.entries({ name: 'Made-Up Event', type: 'In-Game', time_start: '2030-03-01 10:00:00', time_end: '2030-03-11 03:59:59', ...fields })
    .map(([k, v]) => `|${k.padEnd(12)} = ${v}`)
    .join('\n')}\n}}\n${body}`,
})
const event = (p: ReturnType<typeof page>) => {
  const s = sortEvent(p)
  if (!('event' in s)) throw new Error(JSON.stringify(s))
  return s.event
}

describe('listedEvents', () => {
  it('reads current and upcoming events, once each, and not the permanent ones', () => {
    const row = (href: string) => `<tr><td><a href="/wiki/${href}" title="x"><img></a><br /><a href="/wiki/${href}">x</a></td><td>dates</td></tr>`
    const table = (id: string, rows: string) => `<h3><span id="${id}">${id}</span></h3><table><tbody><tr><th>Event</th></tr>${rows}</tbody></table>`
    const html = table('Current', row('Snow_Day') + row('Rain/2030-03-01')) + table('Upcoming', row('Cat%27s_Tale') + row('Snow_Day')) + table('Permanent', row('Forever'))
    expect(listedEvents(html)).toEqual(['Snow Day', 'Rain/2030-03-01', "Cat's Tale"])
    expect(listedEvents('<p>Something else</p>')).toEqual([])
  })
})

describe('isoTime', () => {
  it('takes server time unless an offset is given', () => {
    expect(isoTime('2030-03-01 10:00:00', '')).toBe('2030-03-01T10:00:00-05:00')
    expect(isoTime('2030-03-01 10:00:00', 'GMT+8')).toBe('2030-03-01T10:00:00+08:00')
    expect(isoTime('2030-03-01', '')).toBeUndefined()
    expect(isoTime('2030-13-01 10:00:00', '')).toBeUndefined()
    expect(isoTime('2030-03-01 10:00:00', 'soon')).toBeUndefined()
  })
})

describe('sortEvent', () => {
  it('sorts by the kind of event', () => {
    const section = (fields: Record<string, string>) => event(page(fields)).section
    expect(section({})).toBe('limited')
    expect(section({ group: 'Flagship' })).toBe('limited')
    expect(section({ group: 'Login', group2: 'Mail' })).toBe('limited')
    expect(section({ group: 'Stygian Onslaught' })).toBe('endgame')
    expect(section({ group: 'Exploration Mission' })).toBe('longterm')
    expect(section({ name: 'Overflowing Favor 2030-03-01' })).toBe('resin')
    expect(section({ name: 'Ley Line Overflow 2030-03-01' })).toBe('resin')
  })
  it("shows an Archon Quest's bonus rewards as the main story", () => {
    const e = event(page({ group: 'Archon Quest' }))
    expect(e).toMatchObject({ section: 'story', series: 'Main story' })
    expect(e).not.toHaveProperty('stays')
  })
  it('hides what the tab is not for', () => {
    for (const group of ['Battle Pass', 'Test Run', 'Heated Battle Mode', 'Discount', 'Mail', 'Sub']) expect(sortEvent(page({ group }))).toHaveProperty('hidden')
    expect(sortEvent(page({ group: 'Mail', group2: 'Miliastra Wonderland' }))).toHaveProperty('hidden')
    expect(sortEvent(page({ type: 'Web', name: 'Miliastra Wonderland: Something' }))).toHaveProperty('hidden')
    expect(sortEvent(page({ time_end: 'none' }))).toHaveProperty('hidden')
  })
  it('tells web events apart', () => {
    const web = (body: string, group = '') => sortEvent(page({ type: 'Web', group }, body))
    expect(web('Light up the lanterns to earn Primogems.')).toMatchObject({ event: { section: 'web' } })
    expect(web('Light up the lanterns to earn Primogems.')).not.toHaveProperty('event.lowPriority')
    expect(web('Invite returning Travelers to get tickets for the prize draw.')).toMatchObject({ event: { section: 'web', lowPriority: true } })
    expect(web('Refer to the corresponding social media platforms.')).toHaveProperty('hidden')
    expect(web('Sign in for 7 days.', 'Login')).toHaveProperty('hidden')
  })
  it('keeps free 5★ events, except those only for new accounts', () => {
    const group = 'Anniversary 5-Star Character Selection'
    const later = '\n===Summary===\n* Travelers who register after this version can join a later event.'
    expect(event(page({ group }, `===Requirements===\n* Adventure Rank 18${later}`))).toMatchObject({ section: 'longterm', reward: 'Free 5★ of your choice' })
    expect(sortEvent(page({ group, time_end: '' }, `===Requirements===\n* Travelers who have completed registration after the update${later}`))).toHaveProperty('hidden')
  })
  it('shows an unknown kind, and says so', () => {
    expect(sortEvent(page({ group: 'Fishing' }))).toMatchObject({ event: { section: 'limited' }, unknownGroup: 'Fishing' })
  })
  it('reads name, times, rewards and link', () => {
    const p = page({ name: 'Snow Day 2030-03-01', link: 'https://www.hoyolab.com/article/1', rewardType: 'Weapon', reward: 'Big Stick', time_start_offset: 'GMT+8' }, '{{Event Rewards\n|Primogem = 1,060\n}}')
    expect(event(p)).toEqual({ name: 'Snow Day', section: 'limited', start: '2030-03-01T10:00:00+08:00', end: '2030-03-11T03:59:59-05:00', reward: '1,060 Primogems, Big Stick', link: 'https://www.hoyolab.com/article/1' })
  })
  it('starts resin bonuses at the daily reset', () => {
    expect(event(page({ name: 'Overflowing Favor 2030-03-01' })).start).toBe('2030-03-01T04:00:00-05:00')
  })
  it('lists the Disturbance Outbreak in Stygian Onslaught under resin', () => {
    const part = (body: string) => sortEvent(page({ name: 'Stygian Onslaught: Made-Up', group: 'Stygian Onslaught', time_start: '2030-02-20 10:00:00', time_end: '2030-03-26 03:59:59' }, body))
    const outbreak = { name: 'Disturbance Outbreak', section: 'resin', start: '2030-02-20T10:00:00-05:00' }
    for (const dash of ['-', '~']) {
      expect(part(`* Disturbance Outbreak: 2030/02/20 10:00 ${dash} 2030/03/04 03:59`)).toMatchObject({ event: { section: 'endgame' }, part: { ...outbreak, end: '2030-03-04T03:59:59-05:00' } })
    }
    // Without dates on the page: 10 days.
    expect(part('* Disturbance Outbreak: In the first 10 days')).toMatchObject({ part: { ...outbreak, end: '2030-03-02T03:59:59-05:00' } })
    expect(sortEvent(page({}))).not.toHaveProperty('part')
  })
  it('ignores commented-out values, and leaves an unknown end out', () => {
    expect(event(page({ time_end: '<!--2030-03-11 03:59:59-->' }))).not.toHaveProperty('end')
  })
  it("only keeps links to the game's own sites", () => {
    for (const link of ['https://example.com/x', 'https://hoyolab.com.example.com/x', 'javascript:alert(1)', 'http://www.hoyolab.com/x']) expect(event(page({ link }))).not.toHaveProperty('link')
  })
  it('reports pages it cannot read', () => {
    expect(sortEvent({ title: 'X', text: '' })).toHaveProperty('problem')
    expect(sortEvent(page({ time_start: 'TBA' }))).toHaveProperty('problem')
    expect(sortEvent(page({ time_end: '2030-02-01 00:00:00' }))).toHaveProperty('problem')
  })
})

describe('applyNotices', () => {
  const base: GameEvent = { name: 'Snow Day', section: 'limited', start: '2030-03-01T10:00:00-05:00', end: '2030-03-11T03:59:59-05:00' }
  const notice = (subtitle: string, end_time: string) => ({ title: '', subtitle, end_time })
  const end = (e: GameEvent, ...n: ReturnType<typeof notice>[]) => applyNotices([e], n).events[0].end
  it('takes the official end when the wiki is off', () => {
    expect(end(base, notice('"Snow Day"', '2030-03-15 03:59:59'))).toBe('2030-03-15T03:59:59-05:00')
    expect(end({ ...base, end: undefined }, notice('Snow Day', '2030-03-15 03:59:59'))).toBe('2030-03-15T03:59:59-05:00')
  })
  it('ignores time zone differences, old notices and web events', () => {
    expect(end({ ...base, end: '2030-03-11T17:00:00-05:00' }, notice('Snow Day', '2030-03-12 06:00:00'))).toBe('2030-03-11T17:00:00-05:00')
    expect(end(base, notice('Snow Day', '2030-02-01 03:59:59'))).toBe(base.end)
    expect(end({ ...base, section: 'web' }, notice('Snow Day', '2030-03-15 03:59:59'))).toBe(base.end)
  })
  it("ends Stygian Onslaught with the patch, whichever time zone the patch's end comes in", () => {
    const stygian: GameEvent = { ...base, name: 'Stygian Onslaught', section: 'endgame' }
    for (const time of ['2030-04-10 06:00:00', '2030-04-09 23:00:00', '2030-04-09 17:00:00']) {
      expect(end(stygian, notice('Version 9.9 Update Details', time))).toBe('2030-04-09T03:59:59-05:00')
    }
  })
})

describe('nextList', () => {
  const a: GameEvent = { name: 'A', section: 'limited', start: '2030-03-01T00:00:00Z', end: '2030-03-05T00:00:00Z' }
  const b: GameEvent = { name: 'B', section: 'limited', start: '2030-03-02T00:00:00Z', end: '2030-03-20T00:00:00Z' }
  const now = Date.parse('2030-03-10T00:00:00Z')
  it('changes nothing when an event just finished', () => {
    const old = [a, b]
    expect(nextList(old, [b], now)).toBe(old)
  })
  it('waits for the shop of a finished event', () => {
    const shop: GameEvent = { ...a, shop: { name: 'Shop', end: '2030-03-15T00:00:00Z' } }
    expect(nextList([shop, b], [b], now)).toEqual([b])
    expect(nextList([a, b], [shop, b], now)).toEqual([shop, b])
    const old = [shop, b]
    expect(nextList(old, [b], Date.parse('2030-03-16T00:00:00Z'))).toBe(old)
  })
  it('saves new, changed and cancelled events, by start', () => {
    const c: GameEvent = { ...b, name: 'C', start: '2030-03-01T12:00:00Z' }
    expect(nextList([a, b], [b, c], now)).toEqual([c, b])
    expect(nextList([a, b], [{ ...b, end: '2030-03-21T00:00:00Z' }], now)).toHaveLength(1)
    expect(nextList([b, c], [b], now)).toEqual([b])
  })
})
