import { describe, expect, it } from 'vitest'
import { noticeText, patchNotes } from './notes.ts'
import type { Notice } from './parse.ts'
import { addRewards, enigmaSeason, movedInNotes, movedResets, roundsOnCalendar, roundsOnWiki, seasonPhases, sortZzzEvent, storyInNotes } from './zzz.ts'

// Made-up events, laid out like the wiki's pages.
const page = (fields: Record<string, string>, body = '', title = fields.name ?? 'Made-Up Event') => ({
  title,
  text: `{{Stub}}\n{{Event Infobox\n${Object.entries({ name: 'Made-Up Event', type: 'In-Game', time_start: '2030-03-01 10:00:00', time_end: '2030-03-11 03:59:59', ...fields })
    .map(([k, v]) => `|${k.padEnd(12)} = ${v}`)
    .join('\n')}\n}}\n${body}`,
})
const event = (...p: Parameters<typeof page>) => {
  const s = sortZzzEvent(page(...p))
  if (!('event' in s)) throw new Error(JSON.stringify(s))
  return s.event
}

describe('sortZzzEvent', () => {
  it('sorts by the kind of event', () => {
    expect(event({}).section).toBe('limited')
    expect(event({ group: 'Flagship' }).section).toBe('limited')
    expect(event({ group: 'Region Exploration' }).section).toBe('seasonal')
    expect(event({ type: 'Annihilation Simulacrum', group: 'Outpost Battlefront' }).section).toBe('seasonal')
    expect(event({ group: 'Check-In' }).section).toBe('login')
    expect(event({ type: 'Web' }).section).toBe('web')
    expect(event({ type: 'In-Game', type2: 'Web' }).section).toBe('limited')
  })
  it('names what drops double', () => {
    expect(event({ group: 'Double Drops', name: 'Advanced Bounty: Area Patrol' })).toMatchObject({ section: 'resin', reward: 'Double Area Patrol rewards' })
    expect(event({ group: 'Triple Drops', name: 'Something New' })).toMatchObject({ section: 'resin', reward: 'Triple rewards' })
  })
  it('spots spending events by their text', () => {
    expect(event({}, '* During the event, purchasing [[Monochrome]]s gives stubs.')).toMatchObject({ section: 'spending', reward: 'For topping up' })
    expect(event({}, '* spend a specified number of [[Encrypted Master Tape]]s')).toMatchObject({ section: 'spending', reward: 'For pulling' })
  })
  it('reads log-in rewards from the box or the text', () => {
    expect(event({ group: 'Check-In' }, 'obtain {{Item|Polychrome|x=1,600}}').reward).toBe('1,600 Polychromes')
    expect(event({ group: 'Check-In' }, 'obtain Encrypted Master Tape ×10!').reward).toBe('10 Encrypted Master Tapes')
    expect(event({ group: 'Check-In' }, '{{Event Rewards\n|Polychrome = 480\n}}').reward).toBe('480 Polychromes')
    expect(event({ group: 'Special Visitor' }, 'log in to obtain the limited S-Rank [[Agent]] [[Somebody]]').reward).toBe('Free S-Rank: Somebody')
    expect(event({ group: 'Anniversary' }, 'log in to claim a limited S-Rank Agent of choice')).toMatchObject({ section: 'login', reward: 'Free S-Rank of your choice' })
    // Elsewhere the first amount in the text could be anything.
    expect(event({}, 'daily Polychrome ×30')).not.toHaveProperty('reward')
  })
  it('hides what the tab is not for', () => {
    const hidden: Parameters<typeof page>[] = [
      [{ time_end: 'none' }],
      [{ group: 'Permanent' }],
      [{ name: 'New Eridu City Fund' }],
      [{ type2: 'Audition Stage' }],
      [{ group: 'Potential Hypothesis' }],
      [{ type: 'Collaboration' }],
      [{ type: '', group: 'Enigma of the Labyrinth' }],
      [{ type: 'Web', type2: 'Social Media' }],
      [{ type: 'Deadly Assault', group: 'Outpost Battlefront', name: 'Deadly Assault' }],
      [{ name: 'Battle Trial: Tidal Wave' }],
    ]
    for (const p of hidden) expect(sortZzzEvent(page(...p))).toHaveProperty('hidden')
  })
  it('shows a new version of a mode that had stopped', () => {
    expect(event({ name: 'Battle Trial: Something New' }).section).toBe('seasonal')
    expect(event({ type: 'Threshold Simulation', group: 'Outpost Battlefront', name: 'Something New' }).section).toBe('seasonal')
  })
  it('puts invite events last, as one series', () => {
    expect(event({ type: 'Web', name: 'Return to Ridu: Again' })).toMatchObject({ section: 'web', lowPriority: true, series: 'Return to Ridu' })
  })
  it('shows an unknown kind, and says so', () => {
    expect(sortZzzEvent(page({ group: 'Fishing' }))).toMatchObject({ event: { section: 'limited' }, unknownGroup: 'Fishing' })
  })
  it("reads times, and knows the patch's end is in Asia's time", () => {
    expect(event({ time_start: '2030-03-01 11:00', time_start_offset: 'UTC+8', time_end: '2030-04-10 05:59:59' })).toMatchObject({ start: '2030-03-01T11:00:00+08:00', end: '2030-04-10T05:59:59+08:00' })
    expect(event({ time_start: '2030-03-01', time_end: '2030-03-05' })).toMatchObject({ start: '2030-03-01T00:00:00-05:00', end: '2030-03-05T23:59:00-05:00' })
    expect(event({ time_end: 'unknown' })).not.toHaveProperty('end')
  })
})

describe('storyInNotes', () => {
  const patch = { start: '2030-03-01T11:00:00+08:00', end: '2030-04-12T05:59:59+08:00' }
  it("has the patch's chapter, not the ones that come before it", () => {
    const notes = noticeText('<p>4. New Story</p><p>• Main Story Season 9 Chapter 2 “A Tale”</p><p>Requirements: Complete Main Story Season 9 Chapter 1 “Old Tale”</p><p>• Agent Trust Events</p>')
    expect(storyInNotes(patch, notes)).toEqual([{ name: 'A Tale', section: 'story', ...patch, stays: true, reward: 'Season 9 Chapter 2', series: 'Main story' }])
  })
})

describe('patchNotes', () => {
  const notice = (subtitle: string, start_time: string, end_time: string): Notice => ({ ann_id: 7, title: '', subtitle, start_time, end_time })
  const now = Date.parse('2030-03-10T00:00:00Z')
  it("takes the patch's dates, whichever server's time they come in", () => {
    const patch = { id: 7, start: '2030-03-06T11:00:00+08:00', end: '2030-04-17T05:59:59+08:00' }
    expect(patchNotes([notice('Version 9.9 Update Details', '2030-03-06 06:00:00', '2030-04-17 06:00:00')], now)).toEqual(patch)
    expect(patchNotes([notice('Version 9.9 Update Details', '2030-03-05 17:00:00', '2030-04-16 17:00:00')], now)).toEqual(patch)
  })
  it('ignores other notices and patches still to come', () => {
    expect(patchNotes([notice('Snow Day', '2030-03-06 06:00:00', '2030-04-17 06:00:00')], now)).toBeUndefined()
    expect(patchNotes([notice('Version 9.9 Update Details', '2030-04-17 06:00:00', '2030-05-29 06:00:00')], now)).toBeUndefined()
  })
  it('reads the text out of escaped HTML', () => {
    expect(noticeText('&lt;p style=&quot;x&quot;&gt;Tom &amp;amp; Jerry&lt;/p&gt;&lt;p&gt;“Hi”&lt;/p&gt;')).toBe(' Tom & Jerry "Hi" ')
  })
})

// The wording of real patch notes, with made-up names.
describe('enigmaSeason', () => {
  const patch = { start: '2030-03-06T11:00:00+08:00', end: '2030-04-17T05:59:59+08:00' }
  const commissions = { name: 'Season commissions', cardName: 'Operation Bagel: commissions', section: 'seasonal', ...patch, phases: 6 }
  it('finds a side mode listed as new gameplay, with its own end', () => {
    const notes = '8. New Gameplay • Enigma of the Labyrinth: Card Shark Event Duration: After the Version 9.9 update – 2030/04/10 03:59 (server time) Requirements: x ▶ Enigma of the Labyrinth: Deep Dive • Adds the all-new season. ▶ Others'
    expect(enigmaSeason(patch, notes, 6)).toEqual([
      { ...commissions, reward: 'Operation Bagel: Deep Dive' },
      { name: 'Card Shark: season missions', section: 'seasonal', series: 'Card Shark', start: patch.start, end: '2030-04-10T03:59:00-05:00' },
    ])
  })
  it('finds a side mode that is a themed event', () => {
    const notes = '▶ Enigma of the Labyrinth: Ghost Trial • Adds Prisms for Somebody. • Adds the new "Ghost Trial" themed event. Proxies can. ▶ Others • Adds the new "Unrelated" themed event.'
    expect(enigmaSeason(patch, notes, 6)[1]).toMatchObject({ name: 'Ghost Trial: season missions', end: patch.end })
  })
  it('has just the commissions when there is no side mode', () => {
    expect(enigmaSeason(patch, '▶ Enigma of the Labyrinth: Operation Bagel II • Adds Gear. ▶ Others • Adds the new "Unrelated" themed event.', 6)).toEqual([{ ...commissions, reward: 'Operation Bagel II' }])
    expect(enigmaSeason(patch, 'Nothing about it', 6)).toEqual([{ ...commissions, reward: 'Operation Bagel' }])
  })
  it("counts the current season's phases", () => {
    expect(seasonPhases('==Current Season==\n===Phase I===\nx\n===Phase II===\n==Past Seasons==\n===Phase I===\n')).toBe(2)
    expect(seasonPhases('')).toBe(0)
  })
})

describe('moved resets', () => {
  const cycles = [{ name: 'Deadly Assault', days: 14, from: '2030-03-01T04:00:00-05:00' }]
  const now = Date.parse('2030-03-05T00:00:00Z')
  const early = { name: 'Deadly Assault', from: '2030-03-15T09:00:00.000Z', to: '2030-03-13T09:00:00.000Z' }
  it('reads an end time that was adjusted', () => {
    const notes = '※ The end time for Deadly Assault in Version 9.9 Phase III has been adjusted from 2030/03/15 03:59 (server time) to 2030/03/13 03:59 (server time). Proxies'
    expect(movedResets(cycles, [], movedInNotes(notes), now)).toEqual([early])
  })
  it('reads when a phase starts', () => {
    const notes = "※ Phase I of Version 9.9's Deadly Assault will be updated on 2030/03/13 04:00 (UTC+8) Phase II"
    expect(movedResets(cycles, [], movedInNotes(notes), now)).toEqual([{ ...early, to: '2030-03-12T20:00:00.000Z' }])
  })
  it('reads the wiki and the calendar', () => {
    const wiki = roundsOnWiki([page({ time_start: '2030-03-01 04:00:00', time_end: '2030-03-13 03:59:59' }, '', 'Deadly Assault/2030-03-01'), page({}, '', 'Snow Day')])
    expect(movedResets(cycles, [], wiki, now)).toEqual([early])
    const asia = (t: string) => Date.parse(t) / 1000
    const calendar = roundsOnCalendar({ challenges: [{ name: 'Deadly Assault', start_time: asia('2030-03-01T04:00:00+08:00'), end_time: asia('2030-03-13T03:59:59+08:00') }, { name: 'Deadly Assault', start_time: 1, end_time: null }] })
    expect(movedResets(cycles, [], calendar, now)).toEqual([early])
  })
  it('works for the round after a moved one', () => {
    const wiki = roundsOnWiki([page({ time_start: '2030-03-13 04:00:00', time_end: '2030-03-29 03:59:59' }, '', 'Deadly Assault/2030-03-13')])
    expect(movedResets(cycles, [early], wiki, Date.parse('2030-03-14T00:00:00Z'))).toEqual([early])
  })
  it('trusts the first source, and drops a move that was taken back', () => {
    const [moved, onTime] = ['2030-03-13T03:59:59-05:00', '2030-03-15T03:59:59-05:00'].map((end) => ({ name: 'Deadly Assault', start: '2030-03-01T04:00:00-05:00', end }))
    expect(movedResets(cycles, [], [moved, onTime], now)).toEqual([early])
    expect(movedResets(cycles, [early], [], now)).toEqual([early])
    expect(movedResets(cycles, [early], [onTime], now)).toEqual([])
    // Once it has passed, it still says when the running round began.
    expect(movedResets(cycles, [early], [onTime], Date.parse('2030-03-16T00:00:00Z'))).toEqual([early])
  })
  it('ignores nonsense', () => {
    expect(movedResets(cycles, [], [{ name: 'Deadly Assault', start: '2030-03-01T04:00:00-05:00', end: '2030-05-13T03:59:59-05:00' }], now)).toEqual([])
  })
})

it('addRewards fills gaps only, and keeps what it found before', () => {
  const e = { name: 'Snow Day!', section: 'limited' as const, start: '2030-03-01T00:00:00Z' }
  expect(addRewards([e, { ...e, name: 'B', reward: 'Hat' }], { events: [{ name: 'Snow Day', polychrome: 1100 }, { name: 'B', polychrome: 5 }] }, []).map((x) => x.reward)).toEqual(['1,100 Polychromes', 'Hat'])
  expect(addRewards([e], {}, [{ ...e, reward: '300 Polychromes' }])[0].reward).toBe('300 Polychromes')
  expect(addRewards([e], {}, [])[0]).toEqual(e)
})
