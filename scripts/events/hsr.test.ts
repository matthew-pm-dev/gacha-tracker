import { describe, expect, it } from 'vitest'
import { addHsrRewards, arbitrationTheme, hsrSeasons, kindOf, mergeNotes, mergeRounds, noteLines, notesEvents, roundsInNotes, roundsOnHsrCalendar, sortHsrEvent, storyInNotes } from './hsr.ts'

// Made-up events, laid out like the wiki's pages and the official notes.
const page = (fields: Record<string, string>, body = '', title = fields.name ?? 'Made-Up Event') => ({
  title,
  text: `{{Event\n${Object.entries({ name: 'Made-Up Event', type: 'In-Game', time_start: '2030-03-01 04:00:00', time_end: '2030-03-11 03:59:59', ...fields })
    .map(([k, v]) => `|${k.padEnd(12)} = ${v}`)
    .join('\n')}\n}}\n${body}`,
})
const event = (...p: Parameters<typeof page>) => {
  const s = sortHsrEvent(page(...p))
  if (!('event' in s)) throw new Error(JSON.stringify(s))
  return s.event
}
const patch = { version: '9.1', start: '2030-03-01T11:00:00+08:00', end: '2030-04-12T05:59:59+08:00' }
const NOW = Date.parse('2030-03-02T00:00:00Z')

describe('kindOf', () => {
  const section = (name: string, tags: string[] = ['In-Game'], text = '') => {
    const kind = kindOf(name, tags, text)
    return 'hidden' in kind ? 'hidden' : kind.section
  }
  it('hides what is no event', () => {
    expect(section('Nameless Honor', ['In-Game', 'Nameless Honor'])).toBe('hidden')
    expect(section('Aptitude Showcase', ['In-Game', 'Aptitude Showcase'])).toBe('hidden')
    expect(section('"Novaflare" Character Trial Event')).toBe('hidden')
    expect(section('Fashion Guide of the Cosmos: Something')).toBe('hidden')
    expect(section('Cosmic Aesthetics: Something', ['In-Game', 'Store'])).toBe('hidden')
    expect(section('Some Collab', ['Collaboration'])).toBe('hidden')
  })
  it('puts double drops and Trailblaze Power bonuses together', () => {
    expect(kindOf('Planar Fissure', ['In-Game'], '')).toMatchObject({ section: 'resin', extra: 'Double Planar Ornament rewards' })
    expect(kindOf('Garden of Plenty 300%', ['In-Game'], '')).toMatchObject({ extra: 'Triple Calyx rewards' })
    expect(kindOf('New Name', [], 'You can also claim an extra Trailblaze Power ×90 daily!')).toMatchObject({ section: 'resin', extra: '90 Trailblaze Power a day' })
    expect(section('New Name', [], 'consuming Trailblaze Power grants tickets')).toBe('resin')
  })
  it('tells spending and log-in events by their text', () => {
    expect(section('A', [], 'accumulate [[Oneiric Shard]]s and unlock rewards')).toBe('spending')
    expect(section('A', [], 'who spend a total of 50 Star Rail Special Passes')).toBe('spending')
    expect(section('A', [], 'after obtaining "[[Somebody]]" via Warps.')).toBe('spending')
    expect(kindOf('A', [], 'log in to the game to claim the limited 5-star collaboration character Some Body (Harmony: Quantum) ×1')).toMatchObject({ section: 'login', extra: 'Free 5★: Some Body' })
    expect(kindOf('A', [], 'log in to the game to claim a specific 5-star [[character]] and materials')).toMatchObject({ extra: 'Free 5★ of your choice' })
    expect(section('A', ['In-Game', 'Login'])).toBe('login')
  })
  it('shows unknown tags as limited, and names them', () => {
    expect(kindOf('A', ['In-Game', 'Brand New'], '')).toMatchObject({ section: 'limited', unknown: 'Brand New' })
    expect(kindOf('A', ['In-Game', 'Collaboration'], '')).toMatchObject({ section: 'limited', unknown: undefined })
  })
})

describe('sortHsrEvent', () => {
  it('reads dates, also mistyped ones, and rewards', () => {
    expect(event({ name: 'Made-Up Event 2030-03-01', time_end: '2030-03-11 3:59:' }, '{{Event Rewards\n|Stellar Jade = 1,200\n}}')).toEqual({
      name: 'Made-Up Event',
      section: 'limited',
      start: '2030-03-01T04:00:00-05:00',
      end: '2030-03-11T03:59:00-05:00',
      reward: '1,200 Stellar Jade',
    })
  })
  it('puts events for returning players last', () => {
    expect(event({ type: 'Web' }, 'is a Returnee [[Web Event]]')).toMatchObject({ section: 'web', lowPriority: true })
  })
  it('hides permanent events, seasons and streams', () => {
    expect(sortHsrEvent(page({ time_end: 'none' }))).toHaveProperty('hidden')
    expect(sortHsrEvent(page({}, '', 'Currency Wars: Something'))).toHaveProperty('hidden')
    expect(sortHsrEvent(page({ type: 'Web' }, '', 'Honkai: Star Rail Concert/Some Night'))).toHaveProperty('hidden')
  })
})

const NOTES = `<p>5. New Area</p><p>■ Not An Event</p><p>6. New Events</p>
<p><strong>■ Dice &amp; Games</strong></p><p>Roll with it.</p><p>Event Period: After the Version 9.1 update – &lt;t class="t_gl"&gt;2030/04/12 03:59:00&lt;/t&gt;</p><p>Part of the Trailblaze Continuance “Some Story.”</p>
<p>■ Later Event</p><p>Event Period: &lt;t class="t_lc"&gt;2030/03/20 12:00:00&lt;/t&gt; – Before the end of Version 9.1</p>
<p>■ Opening Gifts</p><p>"Small Gift": Log in to claim it!</p><p>Event Period: During Version 9.1</p>
<p>■ New Mode</p><p>Availability: After the Version 9.1 update</p>
<p>■ Big Park</p><p>Place pets.</p><p>■ Big Park: Souvenirs</p><p>Claim Period: After the Version 9.1 update – 2030/04/12 06:00 (UTC+8)</p>
<p>■ No Dates</p><p>Something changed.</p>
<p>7. Others</p><p>■ Gameplay</p><p>This Period's Theme: "Anomaly Arbitration: Big Test"</p>
<p>Apocalyptic Shadow: First</p><p>&lt;t class="t_lc"&gt;2030/03/04 04:00:00&lt;/t&gt; – &lt;t class="t_lc"&gt;2030/04/15 03:59:00&lt;/t&gt;</p>
<p>Memory of Chaos: Second</p><p>2030/03/18 04:00 – 2030/04/29 03:59 (server time)</p>
<p>Isee’s Odyssey: Third</p><p>After the Version 9.1 update – 2030/04/01 03:59 (server time)</p>
<p>Fresh Trial: Fourth</p><p>2030/03/18 04:00 – 2030/04/29 03:59 (server time)</p>`
const lines = noteLines(NOTES)

describe('the patch notes', () => {
  const events = notesEvents(lines, patch)
  it('lists the events with their periods', () => {
    expect(events.map((e) => [e.name, e.start, e.end])).toEqual([
      ['Dice & Games', patch.start, '2030-04-12T03:59:00+08:00'],
      ['Later Event', '2030-03-20T12:00:00-05:00', patch.end],
      ['Opening Gifts', patch.start, patch.end],
      ['New Mode', patch.start, undefined],
      ['Big Park', patch.start, '2030-04-12T06:00:00+08:00'],
      ['No Dates', undefined, undefined],
    ])
    expect(events.filter((e) => e.permanent).map((e) => e.name)).toEqual(['New Mode'])
  })
  it('adds the wiki, without parts of a listed event', () => {
    const pages = [
      page({ name: 'Dice and Games 2030-03-01', time_end: '2030-03-05 03:59:59' }, '{{Event Rewards\n|Stellar Jade = 500\n}}'),
      page({ name: 'Small Gift', type2: 'Login' }),
      page({ name: 'Only On The Wiki' }),
    ]
    const { events: merged } = mergeNotes(events, pages.flatMap((p) => event({ name: p.title }) && [sortHsrEvent(p)].flatMap((s) => ('event' in s ? [s.event] : []))), pages, NOW)
    expect(merged.map((e) => e.name)).toEqual(['Dice & Games', 'Later Event', 'Opening Gifts', 'Big Park', 'Only On The Wiki'])
    expect(merged[0]).toMatchObject({ end: '2030-04-12T03:59:00+08:00', reward: '500 Stellar Jade' })
  })
  it('drops finished events', () => {
    expect(mergeNotes(events, [], [], Date.parse('2030-05-01T00:00:00Z')).events).toEqual([])
  })
  it('reads the end game rounds, and reports new modes', () => {
    const { rounds, unknown } = roundsInNotes(lines, patch)
    expect(rounds).toEqual([
      { name: 'Apocalyptic Shadow', start: '2030-03-04T09:00:00.000Z', end: '2030-04-15T09:00:00.000Z' },
      { name: 'Memory of Chaos', start: '2030-03-18T09:00:00.000Z', end: '2030-04-29T09:00:00.000Z' },
      { name: "Isee's Odyssey", start: '2030-03-01T03:00:00.000Z', end: '2030-04-01T09:00:00.000Z' },
    ])
    expect(unknown).toEqual(['Fresh Trial'])
    expect(arbitrationTheme(lines)).toBe('Big Test')
  })
  it('finds rewards on the calendar, also under the story name', () => {
    const calendar = { events: [{ name: 'Some Story', special_reward: { name: 'Stellar Jade', amount: 1360 } }, { name: 'Gifts', special_reward: { name: 'Star Rail Special Pass', amount: 10 } }] }
    const list = ['Dice & Games', 'Gifts', 'Other'].map((name) => ({ name, section: 'limited' as const, start: patch.start }))
    expect(addHsrRewards(list, calendar, events, []).map((e) => e.reward)).toEqual(['1,360 Stellar Jade', '10 Star Rail Special Passes', undefined])
    expect(addHsrRewards(list, {}, events, [{ ...list[2], reward: 'kept' }])[2].reward).toBe('kept')
  })
})

describe('storyInNotes', () => {
  const quest = (name: string, when = 'Permanently available after the Version 9.1 update') => [`■ ${name}`, 'Something happens.', `Availability: ${when}`, '※ It is recommended to complete the Trailblaze Mission "Far — Old Tale" first.']
  const story = (...entries: string[][]) => storyInNotes(['1. New Story', ...entries.flat(), '2. New Characters', '■ Trailblaze Mission "Not — This"'], patch)
  it('has the main mission without its place, until the patch ends', () => {
    expect(story(quest('Trailblaze Mission "Far — A New, Long Tale"'), quest('Trailblaze Continuance "Far — A Detour"'))).toEqual([
      { name: 'A New, Long Tale', section: 'story', start: patch.start, end: patch.end, stays: true, series: 'Main story' },
    ])
  })
  it('knows the other ways of writing it', () => {
    expect(story(quest('Trailblaze Mission "Far" - "A Tale"'), quest('Trailblaze Mission "Far - B Tale"'), quest('Trailblaze Mission "C Tale"')).map((e) => e.name)).toEqual(['A Tale', 'B Tale', 'C Tale'])
  })
  it('takes a side story when there is no main one, from its own date', () => {
    expect(story(quest('Trailblaze Continuance "Far — A Detour"', 'Long-term available after 2030/03/20 12:00 (server time)'))).toMatchObject([{ name: 'A Detour', start: '2030-03-20T12:00:00-05:00' }])
    expect(storyInNotes(['1. New Events'], patch)).toEqual([])
  })
})

describe('rounds', () => {
  const r = (name: string, start: string, end = start) => ({ name, start, end })
  it("reads the calendar's European times as server times", () => {
    const at = (iso: string) => Date.parse(iso) / 1000
    expect(roundsOnHsrCalendar({ challenges: [{ type_name: 'ChallengeTypeBoss', start_time: at('2030-03-04T03:00:00Z'), end_time: at('2030-04-15T02:59:59Z') }, { type_name: 'Other', start_time: 1, end_time: 2 }] })).toEqual([
      r('Apocalyptic Shadow', '2030-03-04T09:00:00.000Z', '2030-04-15T09:00:00.000Z'),
    ])
  })
  it('prefers the first source and keeps three per mode', () => {
    const old = ['2030-01-07', '2030-02-18', '2030-04-01', '2030-05-13'].map((d) => r('Memory of Chaos', `${d}T09:00:00.000Z`, 'old'))
    const merged = mergeRounds([r('Memory of Chaos', '2030-05-06T09:00:00.000Z', 'notes')], old)
    expect(merged.map((m) => [m.start.slice(0, 10), m.end])).toEqual([['2030-02-18', 'old'], ['2030-04-01', 'old'], ['2030-05-06', 'notes']])
  })
})

describe('hsrSeasons', () => {
  it('takes the running season: per patch for Currency Wars', () => {
    const pages = [
      page({ time_start: '2029-01-01 04:00:00', time_end: '2030-02-01 04:00:00' }, '', 'Currency Wars: Old One'),
      page({ time_start: '2030-02-01 04:00:00', time_end: 'none' }, '', 'Currency Wars: New One'),
      page({ time_start: '2029-12-01 04:00:00', time_end: 'none' }, '', 'Divergent Universe: Stories'),
    ]
    expect(hsrSeasons(pages, patch, [], NOW)).toEqual([
      { name: 'Currency Wars', section: 'seasonal', start: patch.start, end: patch.end, reward: 'New One' },
      { name: 'Divergent Universe', section: 'seasonal', start: '2029-12-01T04:00:00-05:00', reward: 'Stories' },
    ])
  })
  it('keeps the last one when the wiki has none', () => {
    const old = [{ name: 'Currency Wars', section: 'seasonal' as const, start: patch.start }]
    expect(hsrSeasons([], patch, old, NOW)).toEqual(old)
  })
})
