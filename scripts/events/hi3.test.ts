import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../../src/games/events/types.ts'
import { hi3Notes, hi3Patch, htmlLines, keepUnread, latestPatchNotes, notesOnly, previewStarts, sortHi3Event, type Patch } from './hi3.ts'

const page = (title: string, body = '', start = '2030-10-22 05:00', end = '2030-12-24 04:00') => ({
  title,
  text: `{{Event Entry\n|start = ${start}\n|end   = ${end}\n|version = 9.1\n}}\n${body}\n[[Category:Honkai Impact 3 Wiki]]`,
})
const tag = (kind: string) => `[[Category:${kind}]]`
const sorted = (...args: Parameters<typeof page>) => {
  const s = sortHi3Event(page(...args))
  if (!('event' in s)) throw new Error(JSON.stringify(s))
  return s.event
}
const PATCH: Patch = { version: '9.1', start: '2030-10-22T05:00:00-05:00', end: '2030-12-24T04:00:00-05:00' }
const NOW = Date.parse('2030-11-01T00:00:00Z')

describe('the wiki pages', () => {
  it("reads times on the server's clock", () =>
    expect(sorted('Sand Castle (v9.1)', tag('Featured Events'))).toEqual({ name: 'Sand Castle', section: 'limited', tag: 'Featured', start: PATCH.start, end: PATCH.end }))

  it('sorts by the kind on the wiki', () => {
    const section = (kind: string) => sorted('X', tag(kind)).section
    expect(section('Bingo Events')).toBe('minor')
    expect(section('Puzzle Events')).toBe('minor')
    expect(section('Login Bonus Events')).toBe('login')
    expect(section('Time Capsule Events')).toBe('shops')
    expect(section('Top-up Bonus Events')).toBe('spending')
    expect(section('Spending Bonus Events')).toBe('spending')
    expect(section('Web Events')).toBe('web')
  })

  it('sorts untagged ones by name and text', () => {
    expect(sorted('Powered Duo (v9.1)').section).toBe('modes')
    expect(sorted('Sand Castle', 'A new game! Participate in the event and complete missions on the event panel.').section).toBe('limited')
    expect(sorted('Free Suit', 'During the event, complete 4 of 5 missions to get a card!').section).toBe('login')
    // Only the introduction counts.
    expect(sorted('Card Cup', 'Play cards!\n\n==Time==\nx\n\n==Details==\nMany stages. Complete specific stages to go on.').section).toBe('limited')
  })

  it('names chapters and reruns', () => {
    expect(sorted('Part 2 Chapter XX Debut', tag('Debut Events'))).toMatchObject({ name: 'Part 2 Chapter XX', section: 'story', series: 'Main story' })
    expect(sorted('Sand Castle/Rerun', tag('Featured Events'))).toMatchObject({ name: 'Sand Castle', tag: 'Rerun' })
  })

  it('shows outfits that are sold and hides those that are drawn', () => {
    expect(sorted('Blue Coat Debut', `==Price==\n1,000\n${tag('Debut Events')}`)).toMatchObject({ name: 'Blue Coat', section: 'shops' })
    expect(sortHi3Event(page('Snow Dream', 'Within 10 Snow Dream Outfit Supply drops, you get the outfit.'))).toHaveProperty('hidden')
    expect(sortHi3Event(page('Battle Pass (v9.1)'))).toHaveProperty('hidden')
  })

  it('finds a shop that closes later, in both date styles', () => {
    const shop = (line: string, heading = 'Toy Shop') => sorted('X', `==Time==\nAfter the v9.1 update ~ 04:00, DEC 24\n\n==${heading}==\n{{Quote|Hi}}\n===Time===\n${line}`).shop
    expect(shop('2030-10-22 04:00 ~ 2030-12-31 03:59')).toEqual({ name: 'Toy Shop', end: '2030-12-31T03:59:00-05:00' })
    expect(shop('After the v9.1 update ~ 04:00, JAN 2')).toEqual({ name: 'Toy Shop', end: '2031-01-02T04:00:00-05:00' })
    expect(shop('10:00, NOV 2 ~ 04:00, DEC 24')).toBeUndefined()
    expect(shop('10:00, NOV 2 ~ 04:00, DEC 31', 'Trial Stage')).toBeUndefined()
  })

  it('reads a later time to claim prizes', () =>
    expect(sorted('X', '==Time==\n# Exploration Stage: After the update ~ 11:59, NOV 19\n# Prize-Claiming Stage: 12:00, NOV 19 ~ 04:00, DEC 24', undefined, '2030-11-19 11:59').shop).toEqual({ name: 'Rewards', end: PATCH.end }))

  it('reports a new kind and unreadable dates', () => {
    expect(sortHi3Event(page('X', tag('Karaoke Events')))).toMatchObject({ unknownGroup: 'Karaoke Events' })
    expect(sortHi3Event(page('X', '', '5/25/2018 4:00 AM'))).toHaveProperty('problem')
  })
})

const NOTES = `<p>Welcome to v9.1: Some Name (OCT 22 ~ DEC 24)!</p><p>★ New Battlesuit: Someone</p><p>★ Main Story Part 2: The Long Sea</p><p>New chapter &quot;The Long Sea&quot; is coming soon.</p>
<p>★ Featured Event: Toy House</p><p>Event "Toy House" begins.</p><p>★ Version Event Rerun: Card Cup</p><p>"Card Cup" is coming soon!</p>
<p>★ Login Events: First Gift, Second Gift, and Third ~ Gift</p><p>After the v9.1 update until 04:00, DEC 24, log in.</p><p>From 12:00, OCT 29 to 12:00, NOV 19, log in.</p><p>From 04:00, NOV 2 to 04:00, JAN 7, log in.</p><p>*Until 04:00, DEC 1, more.</p>
<p>★ Carnival Spend Bonuses</p><p>Available after the v9.1 update until 12:00, DEC 4!</p><p>★ Hyperion Arsenal</p><p>Game Adjustments & Optimizations</p><p>★ Featured Event: Not this</p>`

describe('the patch notes', () => {
  const lines = htmlLines(NOTES)
  const events = hi3Notes(lines, PATCH)
  const get = (name: string) => events.find((e) => e.name === name)

  it('takes the newest ones', () => {
    const n = (sTitle: string, dtStartTime: string) => ({ sTitle, dtStartTime, sContent: '' })
    expect(latestPatchNotes([n('v9.0 A Update Announcement', '2030-08-20 11:00:00'), n('v9.1 B Update Announcement', '2030-10-22 11:00:00'), n('Other', '2030-11-01 11:00:00')])?.sTitle).toContain('v9.1')
  })

  it("reads the patch's dates, over New Year too", () => {
    expect(hi3Patch(lines, '2030-10-22 11:00:00')).toEqual(PATCH)
    expect(hi3Patch(['Welcome to v9.2: Name (DEC 24, 2030 ~ FEB 25, 2031)!'], '2030-12-24 12:00:00')).toEqual({ version: '9.2', start: '2030-12-24T05:00:00-05:00', end: '2031-02-25T04:00:00-05:00' })
    expect(hi3Patch(['Something else'], '2030-10-22 11:00:00')).toBeUndefined()
  })

  it('reads the events', () => {
    expect(events.map((e) => e.name)).toEqual(['The Long Sea', 'Toy House', 'Card Cup', 'First Gift', 'Second Gift', 'Third ~ Gift', 'Carnival Spend Bonuses'])
    expect(get('The Long Sea')).toMatchObject({ startUnknown: true, section: 'story' })
    expect(get('Card Cup')).toMatchObject({ startUnknown: true, tag: 'Rerun' })
    expect(get('Toy House')).toEqual({ name: 'Toy House', section: 'limited', tag: 'Featured', start: PATCH.start, end: PATCH.end })
    expect(get('Carnival Spend Bonuses')).toMatchObject({ section: 'spending', end: '2030-12-04T12:00:00-05:00' })
  })

  it('gives each login event its own dates', () => {
    expect(get('First Gift')).toMatchObject({ section: 'login', start: PATCH.start, end: PATCH.end })
    expect(get('Second Gift')).toMatchObject({ start: '2030-10-29T12:00:00-05:00', end: '2030-11-19T12:00:00-05:00' })
    expect(get('Third ~ Gift')).toMatchObject({ start: '2030-11-02T04:00:00-05:00', end: '2031-01-07T04:00:00-05:00' })
  })

  it('finds start dates in the preview post', () => {
    const starts = previewStarts(['On NOV 5, the event "Card Cup" begins. Win a stigma!', 'The featured event "Toy House" will begin on OCT 22.', 'On OCT 16, the event "Early Gift" begins.'], PATCH)
    expect([...starts]).toEqual([
      ['card cup', '2030-11-05T10:00:00-05:00'],
      ['toy house', PATCH.start],
      ['early gift', '2030-10-16T10:00:00-05:00'],
    ])
  })

  it('adds only what the wiki lacks, with a date if there is one', () => {
    const pages = [page('Part 2 Chapter XX Debut', `The Long Sea is out! ${tag('Debut Events')}`), page('Toy House', 'Also try [[Card Cup]].'), page('First Gift'), page('Second Gift'), page('Carnival Spend Bonuses (v9.1)')]
    const extra = notesOnly(events, pages, PATCH, new Map([['card cup', '2030-11-05T10:00:00-05:00']]))
    expect(extra.map((e) => e.name)).toEqual(['Card Cup', 'Third ~ Gift'])
    expect(extra[0]).toMatchObject({ start: '2030-11-05T10:00:00-05:00' })
    expect(extra[0]).not.toHaveProperty('startUnknown')
  })

  it("doesn't take an earlier run's page for the new one", () => {
    const old = page('Card Cup (v8.0)', '', '2029-10-22 05:00', '2029-12-24 04:00')
    expect(notesOnly(events, [old], PATCH, new Map()).map((e) => e.name)).toContain('Card Cup')
  })
})

it('keeps a running event whose page dropped out of the newest ones', () => {
  const event = (name: string, more: Partial<GameEvent> = {}): GameEvent => ({ name, section: 'limited', start: PATCH.start, end: PATCH.end, ...more })
  const old = [event('Gone'), event('Read'), event('Over', { end: '2030-10-30T04:00:00-05:00' }), event('No date', { startUnknown: true }), event('Now hidden')]
  expect(keepUnread([event('Read')], old, [page('Read'), page('Now hidden', '10 x Outfit Supply drops')], NOW).map((e) => e.name)).toEqual(['Gone'])
})
