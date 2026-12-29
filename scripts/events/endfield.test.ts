import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../../src/games/events/types.ts'
import { bulletinLines, endfieldKind, endfieldNotes, endfieldPatch, eventNotice, keepOld, latestNotes, sortEventNotice, splitSeasons, warStages, wikiOnly } from './endfield.ts'

const patch = { start: '2030-02-28T23:00:00-05:00', end: '2030-04-09T17:00:00-05:00' }
const NOTES = `▼// Maintenance Update & Compensation Details
Asia Server: Mar. 1, 2030 at 06:00 – Mar. 1, 2030 at 12:00 (UTC+8)
Americas / Europe Server: Feb. 28, 2030 at 17:00 – Feb. 28, 2030 at 23:00 (UTC-5)
■ New Headhunting Events and Issues
1. [Test Banner] Chartered Headhunting
· Availability: After [Test Patch] version update – Mar. 20, 2030 at 11:59 (server time)
■ New Stories
1. Main Missions
Available up to [Chapter II Process VIII: A Big Finish].
2. Side Missions
[A Story], [Not The Main One]
■ New Events
1. Someone Narrative Event [A Story]
· Event Time: Throughout the [Test Patch] version
2. [New Place] Guide Event
· Event Time: After [Test Patch] version update – Mar. 20, 2030 at 12:00 (server time)
· Event Details: Complete missions to claim [Oroberyl]×1200.
3. [Sanity Supply] Limited-Time Event
■ Event Time:
Asia Server:
Mar. 5, 2030 at 04:00 – Mar. 12, 2030 at 04:00 (server time)
Apr. 3, 2030 at 04:00 – Apr. 10, 2030 at 04:00 (server time)
Americas / Europe Server:
Mar. 5, 2030 at 04:00 – Mar. 12, 2030 at 04:00 (server time)
Apr. 3, 2030 at 04:00 – Apr. 9, 2030 at 17:00 (server time)
■ Event Details: Complete missions to claim Sanity Supply rewards.
4. [Contingency Contract: Test Operation] Challenge Event
· Event Availability: Mar. 20, 2030 at 12:00 (server time) – Before version update and maintenance
· Event Content Update Time: Mar. 27, 2030 at 12:00 (server time)
· [Test Shop] Availability: Mar. 20, 2030 at 12:00 – Apr. 17, 2030 at 04:00 (server time)
5. [Merge Things] Fun & Games Event
· Event Time: 2030/03/10 12:00 – 2030/03/20 04:00 (server time)
· Event Details: Head to the web event and earn [Oroberyl]×300.
6. [Free Friend] Giveaway Event
· Event Time: Sept. 1, 2030 at 12:00 – Sept. 9, 2030 at 12:00 (server time)
· Event Details: Claim the new 5★ operator [Tester].
7. [Odd One] Mystery Event
· Event Time: June 1, 2030 at 12:00 – June 9, 2030 at 12:00 (server time)
■ Event & Gameplay Updates
1. [Echoes of War] Permanent Challenge Mode Update
○[Season of Tests]
· Season Update: After [Test Patch] version update – Mar. 20, 2030 at 11:59 (server time)
· Update Notes: This season features 3 cycles, each including 3 stages.
○ [Season of Checks]
· Season Update: Mar. 20, 2030 at 12:00 (server time) – Before version update and maintenance
· Update Notes: This season features 3 cycles, each including 3 stages.
2. [Umbral Monument] Challenge Gameplay Updated, [Test Series] Stages Available
· Availability: Mar. 6, 2030 at 12:00 (server time)
[Monumental Etching: Test] limited-time challenge event will be available at the same time.
· Event Time: Mar. 6, 2030 at 12:00 – Mar. 20, 2030 at 04:00 (server time)
3. [Delver of the Cryptic Special Edition] Spatial Set Update
· Update Time: Mar. 25, 2030 at 12:00 (server time)
· Update Notes: This puzzle-solving event will introduce the new spatial set [Test Maze]. Rewards include [Oroberyl]×600.
4. [Some Arena] Permanent Gameplay Mode & [Arena Trial] Challenge Event
· Availability: Mar. 8, 2030 at 12:00 (server time)
· Event Time: Mar. 8, 2030 at 12:00 (server time) – Before version update and maintenance
5. [Shattered Protocol] Permanent Gameplay Mode
· Availability: Mar. 8, 2030 at 12:00 (server time)
■ Acquisition Center Update
1. [Not An Event] Pack
▼// Bug Fixes`.split('\n')

const read = endfieldNotes(NOTES, patch)
const get = (name: string) => read.events.filter((e) => e.name === name)
const ms = (t?: string) => Date.parse(t ?? '')

describe('endfieldPatch', () => {
  it("starts when America's maintenance is over and ends when the wiki says", () => {
    const version = { Version: 'Test Patch', NewsNumber: '1', StartTime: '2030-03-01 04:00:00', EndTime: '2030-04-09 22:00:00' }
    const p = endfieldPatch(NOTES, version)!
    expect([ms(p.start), ms(p.end)]).toEqual([ms(patch.start), ms(patch.end)])
    expect(endfieldPatch(NOTES, undefined)).toEqual({ start: patch.start })
    expect(endfieldPatch([], undefined)).toBeUndefined()
  })
})

describe('endfieldNotes', () => {
  it('reads dates in words, in digits and relative to the patch', () => {
    expect(get('New Place')).toEqual([{ name: 'New Place', section: 'limited', start: patch.start, end: '2030-03-20T12:00:00-05:00', reward: '1,200 Oroberyl' }])
    expect(get('Merge Things')).toEqual([{ name: 'Merge Things', section: 'web', start: '2030-03-10T12:00:00-05:00', end: '2030-03-20T04:00:00-05:00', reward: '300 Oroberyl' }])
    expect(get('Free Friend')[0]).toMatchObject({ section: 'login', start: '2030-09-01T12:00:00-05:00', reward: 'Free 5★: Tester' })
  })
  it("takes each run of an event, on America's server", () => {
    expect(get('Sanity Supply').map((e) => [e.section, e.start, e.end])).toEqual([
      ['resin', '2030-03-05T04:00:00-05:00', '2030-03-12T04:00:00-05:00'],
      ['resin', '2030-04-03T04:00:00-05:00', '2030-04-09T17:00:00-05:00'],
    ])
  })
  it('keeps a shop that closes after its event', () => {
    expect(get('Contingency Contract: Test Operation')[0]).toMatchObject({ section: 'endgame', end: patch.end, shop: { name: 'Test Shop', end: '2030-04-17T04:00:00-05:00' } })
  })
  it('finds end game seasons and the event that comes with new stages', () => {
    expect(get('Echoes of War: Season of Tests')[0]).toMatchObject({ section: 'endgame', start: patch.start, end: '2030-03-20T11:59:00-05:00', series: 'Echoes of War' })
    expect(get('Echoes of War: Season of Checks')[0]).toMatchObject({ start: '2030-03-20T12:00:00-05:00', end: patch.end })
    expect(get('Monumental Etching: Test')[0]).toMatchObject({ section: 'endgame', start: '2030-03-06T12:00:00-05:00', end: '2030-03-20T04:00:00-05:00' })
    expect(get('Arena Trial')[0]).toMatchObject({ section: 'limited', start: '2030-03-08T12:00:00-05:00', end: patch.end })
  })
  it("reports a season that doesn't have three cycles", () => {
    const other = NOTES.map((l) => l.replace('3 cycles', '4 cycles'))
    expect(endfieldNotes(other, patch).problems.filter((p) => p.includes('3 cycles'))).toHaveLength(2)
  })
  it('shows puzzle sets as limited events, until the patch ends', () => {
    expect(get('Delver of the Cryptic: Test Maze')).toEqual([
      { name: 'Delver of the Cryptic: Test Maze', section: 'limited', start: '2030-03-25T12:00:00-05:00', end: patch.end, reward: '600 Oroberyl', series: 'Delver of the Cryptic' },
    ])
  })
  it('has main missions and narrative events as the main story, until the patch ends', () => {
    const story = { section: 'story', start: patch.start, end: patch.end, stays: true, series: 'Main story' }
    expect(read.events.filter((e) => e.section === 'story')).toEqual([{ name: 'A Big Finish', reward: 'Chapter II Process VIII', ...story }, { name: 'A Story', ...story }])
  })
  it('reports when there is no story at all', () => {
    const without = NOTES.filter((l) => !/Narrative|Main Missions/.test(l))
    expect(endfieldNotes(without, patch).problems.join()).toContain('No main story found')
  })
  it('stops at the next heading, and reports what has no rule', () => {
    expect(read.names).not.toContain('Not An Event')
    expect(read.problems).toHaveLength(3)
    expect(read.problems.join()).toMatch(/Odd One: new kind of event, "Mystery Event".*Shattered Protocol/)
  })
})

describe("Echoes of War's cycles", () => {
  const stages = warStages('{{EoW season|Season of Tests|cycle1=One; Two: B; Three|cycle2=Four; Five; Six|cycle3=Seven; Eight; Nine}}\n{{EoW season|Season of Checks|cycle1=Ten; Two: B; One}}')
  it("reads their stages from the wiki", () => {
    expect(stages).toEqual({ 'Season of Tests': ['One, Two: B, Three', 'Four, Five, Six', 'Seven, Eight, Nine'], 'Season of Checks': ['Ten, Two: B, One', '', ''] })
  })
  it('splits a season that starts with the patch, and one that starts at noon', () => {
    const cycles = splitSeasons([...get('Echoes of War: Season of Tests'), ...get('Echoes of War: Season of Checks')], stages, [])
    expect(cycles.map((e) => [e.name, e.start, e.end, e.reward])).toEqual([
      ['Echoes of War: Cycle of Tests I', patch.start, '2030-03-08T04:00:00-05:00', 'One, Two: B, Three'],
      ['Echoes of War: Cycle of Tests II', '2030-03-08T04:00:00-05:00', '2030-03-15T04:00:00-05:00', 'Four, Five, Six'],
      ['Echoes of War: Cycle of Tests III', '2030-03-15T04:00:00-05:00', '2030-03-20T11:59:00-05:00', 'Seven, Eight, Nine'],
      ['Echoes of War: Cycle of Checks I', '2030-03-20T12:00:00-05:00', '2030-03-27T04:00:00-05:00', 'Ten, Two: B, One'],
      ['Echoes of War: Cycle of Checks II', '2030-03-27T04:00:00-05:00', '2030-04-03T04:00:00-05:00', undefined],
      ['Echoes of War: Cycle of Checks III', '2030-04-03T04:00:00-05:00', patch.end, undefined],
    ])
    expect(cycles.every((e) => e.section === 'endgame' && e.series === 'Echoes of War' && e.hiddenEarly)).toBe(true)
  })
  it("keeps the stages it knew when the wiki can't be read, and leaves other events alone", () => {
    const season = get('Echoes of War: Season of Tests')
    expect(splitSeasons(season, {}, splitSeasons(season, stages, []))[1].reward).toBe('Four, Five, Six')
    expect(splitSeasons(get('New Place'), stages, [])).toEqual(get('New Place'))
  })
})

describe('endfieldKind', () => {
  it('tells celebrations and other look-alikes apart', () => {
    expect(endfieldKind('Party', 'Celebration Event', 'Sign in for 3 days in total')).toEqual({ section: 'login' })
    expect(endfieldKind('Party', 'Celebration')).toEqual({ section: 'limited' })
    expect(endfieldKind('Pass Gift', 'Tribute Event')).toEqual({ section: 'spending' })
    expect(endfieldKind('Beginner Tribute', 'Permanent Activity')).toEqual({ hidden: 'permanent' })
    expect(endfieldKind('Pictures', 'camera')).toEqual({ section: 'limited' })
  })
})

describe('wikiOnly', () => {
  const row = (Event: string, Type: string, AmeuStartTime: string, AmeuEndTime: string) => ({ Event, Type, AmeuStartTime, AmeuEndTime })
  const now = ms('2030-03-10T00:00:00Z')
  const only = (...rows: ReturnType<typeof row>[]) => wikiOnly(rows, ['Sanity Supply', 'Snapshot: Long Name'], patch, now)
  it("adds what the notes don't name, and the next patch", () => {
    const { events } = only(
      row('Last Week Login', 'Sign-In', '2030-04-03 17:00:00', '2030-04-09 22:00:00'),
      row('Sanity Supply', 'Limited-Time', '2030-03-05 09:00:00', '2030-03-12 09:00:00'),
      row('Sanity Supply', 'Limited-Time', '2030-04-20 09:00:00', '2030-04-27 09:00:00'),
      row('Long Name Extra', 'Sign-In', '2030-04-10 04:00:00', ''),
      row('Season of Later', 'Echoes of War', '2030-04-10 04:00:00', '2030-05-01 04:00:00'),
    )
    expect(events.map((e) => [e.name, e.section, ms(e.start)])).toEqual([
      ['Last Week Login', 'login', ms('2030-04-03T17:00:00Z')],
      ['Sanity Supply', 'resin', ms('2030-04-20T09:00:00Z')],
      ['Long Name Extra', 'login', ms('2030-04-10T04:00:00Z')],
      ['Echoes of War: Season of Later', 'endgame', ms('2030-04-10T04:00:00Z')],
    ])
  })
  it('leaves out what is over, undated, hidden or listed in the notes', () => {
    const { events, problems } = only(
      row('Old', 'Challenge', '2030-01-01 09:00:00', '2030-02-01 09:00:00'),
      row('Old Typo', 'Sign-In', '2030-02-01 09:00:00', '2030-01-01 09:00:00'),
      row('Forever', 'Return', '2029-01-01 09:00:00', ''),
      row('Stages', 'Umbral Monument', '', ''),
      row('Gift', 'mail', '2030-03-05 09:00:00', '2030-03-30 09:00:00'),
      row('Long Name Snapshot: Long Name', 'Camera', '2030-03-05 09:00:00', '2030-03-30 09:00:00'),
    )
    expect(events).toEqual([])
    expect(problems).toEqual([])
  })
  it('shows an event with an impossible end without one, and says so', () => {
    const { events, problems } = only(row('Typo', 'Sign-In', '2030-04-03 17:00:00', '2030-01-09 22:00:00'))
    expect(events[0].end).toBeUndefined()
    expect(problems).toHaveLength(1)
  })
})

describe('keepOld', () => {
  const now = ms('2030-04-10T00:00:00-05:00')
  const event = (name: string, more: Partial<GameEvent> = {}): GameEvent => ({ name, section: 'limited', start: '2030-04-01T00:00:00-05:00', ...more })
  const shop = event('Shop open', { end: patch.end, shop: { name: 'Shop', end: '2030-04-17T04:00:00-05:00' } })
  const wiki = event('From the wiki', { end: '2030-04-20T00:00:00-05:00' })
  it('keeps events with an open shop into the next patch', () => {
    expect(keepOld([event('New')], [shop, wiki], true, now)).toEqual([event('New'), shop])
    expect(keepOld([], [shop], true, ms('2030-04-18T00:00:00-05:00'))).toEqual([])
  })
  it("keeps the wiki's events and ends while it can't be read", () => {
    const known = event('Known', { end: '2030-04-30T00:00:00-05:00' })
    expect(keepOld([event('Known')], [known, wiki], false, now)).toEqual([known, wiki])
  })
})

describe('notices', () => {
  const b = (title: string, displayTime = 1) => ({ cid: '1', title, displayTime })
  it('finds the newest patch notes and notices about one event', () => {
    expect(latestNotes([b('[A] Version Update Notes', 1), b('[B] Version Update Notes', 2), b('[C] Version DEV Comm', 3)])?.title).toBe('[B] Version Update Notes')
    expect(eventNotice(b('[Party] - [Part One] Fest Event Details'))).toEqual({ name: 'Party: Part One', kind: 'Fest Event' })
    expect(eventNotice(b('[Party] Chartered Headhunting'))).toBeUndefined()
  })
  it('reads one', () => {
    const lines = bulletinLines('<p>▼// Event Time</p><p>Asia Server: May 1, 2030 at 12:00 &ndash; x</p><p>Americas / Europe Server: Mar. 2, 2030 at 12:00 (server time) – Before version update and maintenance</p><p>Invite [Returning Members]</p>')
    expect(sortEventNotice('Invites', 'Web Event', lines, patch)).toEqual({ name: 'Invites', section: 'web', start: '2030-03-02T12:00:00-05:00', end: patch.end, lowPriority: true })
    // From the patch before: its "version update" has been.
    expect(sortEventNotice('Invites', 'Web Event', lines, { start: '2030-04-09T23:00:00-05:00', end: '2030-05-20T17:00:00-05:00' })).toBeUndefined()
  })
})
