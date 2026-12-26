import { describe, expect, it } from 'vitest'
import type { EventsConfig, EventSection, GameEvent } from '../games/events/types'
import { cardsPerRow, cardParts, cardRows, endingRows, foldRows, foldsFor, inOrder, openRows, shortEventName, upcomingRows, urgentLines } from './eventcards'
import { eventSections, markEvent, type EventMark } from './events'

const DAY = 86_400_000
const now = Date.parse('2030-03-10T12:00:00Z')
const inDays = (d: number) => new Date(now + d * DAY).toISOString()
const ev = (name: string, days: number, section: EventSection = 'limited', more: Partial<GameEvent> = {}): GameEvent => ({ name, section, start: inDays(-10), end: inDays(days), ...more })
const IDS: EventSection[] = ['limited', 'endgame', 'weekly', 'seasonal', 'resin', 'login', 'spending', 'web']
const cfg = (...list: GameEvent[]): EventsConfig => ({ sections: IDS.map((id) => ({ id, name: id })), serverOffset: -5, resets: [], source: { name: '', url: '' }, list })
const names = (c: EventsConfig, marks: EventMark[] = [], when = now) => openRows(c, when, marks).map((r) => r.name)

describe('openRows', () => {
  it('has limited events, end game and bonuses, ending soonest first', () => {
    expect(names(cfg(ev('Late', 20), ev('Tower', 8, 'endgame'), ev('Double drops', 12, 'resin'), ev('Unknown', 0, 'limited', { end: undefined }), ev('Soon', 1)))).toEqual(['Soon', 'Tower', 'Double drops', 'Late', 'Unknown'])
  })
  it('leaves out logins, spending, returning-player and upcoming events', () => {
    expect(names(cfg(ev('A', 1, 'login'), ev('B', 1, 'spending'), ev('C', 1, 'web', { lowPriority: true }), ev('D', 9, 'limited', { start: inDays(1) })))).toEqual([])
  })
  it('has weekly and seasonal content any time, web events for the last 3 days', () => {
    expect(names(cfg(ev('W', 6, 'weekly'), ev('S', 30, 'seasonal'), ev('Web', 3.1, 'web')))).toEqual(['W', 'S'])
    expect(names(cfg(ev('Web', 2.9, 'web')))).toEqual(['Web'])
  })
  it('shortens long names at the colon, unless two would look the same', () => {
    expect(shortEventName('Echoes of War: Season of Wariness')).toBe('Echoes of War')
    expect(shortEventName('Tower: Part Two')).toBe('Tower: Part Two')
    expect(names(cfg(ev('Tycoon Simulator: first missions', 1), ev('Tycoon Simulator: other missions', 2)))).toEqual(['Tycoon Simulator: first missions', 'Tycoon Simulator: other missions'])
  })
})

describe('folds', () => {
  const many = (section: EventSection, n: number) => Array.from({ length: n }, (_, i) => ev(`${section} ${i + 1}`, i + 1, section))
  const folds = (...list: GameEvent[]) => foldsFor(openRows(cfg(...list), now))
  it('folds weeklies and seasonal content from three left, end game from four', () => {
    expect(folds(...many('weekly', 2), ...many('seasonal', 2), ...many('endgame', 3), ...many('limited', 9))).toEqual([])
    expect(folds(...many('weekly', 3), ...many('seasonal', 3), ...many('endgame', 4))).toEqual(['endgame', 'weekly', 'seasonal'])
  })
  it('counts only what is left', () => {
    const c = cfg(...many('weekly', 3))
    const marks = markEvent([], eventSections(c, now).find((s) => s.id === 'weekly')!.events[0], 'done', now)
    expect(foldsFor(openRows(c, now, marks))).toEqual([])
  })
  it('puts a fold where its first to end would be', () => {
    const rows = foldRows(openRows(cfg(ev('A', 0.5), ev('B', 2), ...many('weekly', 3)), now), ['weekly'], now)
    expect(rows.map((r) => r.name)).toEqual(['A', 'Weeklies (3 left)', 'B'])
    expect(rows[1]).toMatchObject({ end: inDays(1), fold: { rows: [{ name: 'weekly 1' }, { name: 'weekly 2' }, { name: 'weekly 3' }] } })
  })
  it('keeps a fold down to the last one, and drops it when empty', () => {
    const rows = openRows(cfg(...many('weekly', 1)), now)
    expect(foldRows(rows, ['weekly', 'seasonal'], now).map((r) => r.name)).toEqual(['Weeklies (1 left)'])
    expect(foldRows(rows, [], now)).toEqual(rows)
  })
})

describe('an event and its shop', () => {
  const c = cfg(ev('Fair', 2, 'limited', { shop: { name: 'Event shop', end: inDays(6) } }))
  const row = (when: number, marks: EventMark[] = []) => eventSections(c, when, marks)[0].events[0]
  const done = markEvent([], row(now), 'done', now)
  it('lets the shop take over once the event is done, near its end', () => {
    expect(row(now, done)).toMatchObject({ shopOnly: true, doneEarly: true })
    expect(row(now, done).mark).toBeUndefined()
    expect(names(c, done)).toEqual([])
    expect(names(c, done, now + 4 * DAY)).toEqual(['Shop: Fair'])
    expect(row(now + 4 * DAY, done).doneEarly).toBeUndefined()
  })
  it('marks the shop by itself, and undoes it without undoing the event', () => {
    const both = markEvent(done, row(now, done), 'done', now)
    expect(both).toHaveLength(2)
    expect(row(now, both).mark).toBe('done')
    expect(names(c, both, now + 4 * DAY)).toEqual([])
    expect(markEvent(both, row(now, both), null, now)).toEqual(done)
  })
  it('hides the shop of an ignored event, until that is undone', () => {
    const ignored = markEvent([], row(now), 'ignored', now)
    const shop = row(now + 4 * DAY, ignored)
    expect(shop).toMatchObject({ shopOnly: true, mark: 'ignored' })
    expect(markEvent(ignored, shop, null, now)).toEqual([])
  })
})

describe('cardRows', () => {
  const many = (days: number, n: number, section?: EventSection) => Array.from({ length: n }, (_, i) => ev(`${days}-${i}`, days, section))
  const card = (...list: GameEvent[]) => cardRows(openRows(cfg(...list), now), now)
  it('stops at 6 and counts the rest', () => {
    const { rows, more } = card(...many(9, 8))
    expect([rows.length, more]).toEqual([6, 2])
  })
  it('goes past 6 for what ends within 5 days', () => {
    const { rows, more } = card(...many(4, 8), ...many(9, 2))
    expect([rows.length, more]).toEqual([8, 2])
  })
  it("doesn't count or cut off weekly and seasonal content, folded or not", () => {
    const list = openRows(cfg(...many(9, 7), ...many(20, 3, 'weekly'), ...many(30, 2, 'seasonal')), now)
    const { rows, more } = cardRows(foldRows(list, ['weekly'], now), now)
    expect(rows.slice(-3).map((r) => r.name)).toEqual(['Weeklies (3 left)', '30-0', '30-1'])
    expect([rows.length, more]).toEqual([9, 1])
  })
  it('never cuts off a bonus', () => {
    const { rows, more } = card(...many(9, 7), ev('Double drops', 12, 'resin'))
    expect(rows.at(-1)!.name).toBe('Double drops')
    expect([rows.length, more]).toEqual([6, 2])
  })
})

describe('cardParts', () => {
  const parts = (...list: GameEvent[]) => cardParts(openRows(cfg(...list), now)).map((p) => [p.id, p.rows.map((r) => r.name)])
  it('has events, end game, weekly, seasonal, the rest, then shops', () => {
    expect(parts(ev('S', 1, 'seasonal'), ev('W', 1, 'weekly'), ev('Tower', 2, 'endgame'), ev('B', 4), ev('A', 3), ev('Bonus', 5, 'resin'), ev('Over', -1, 'limited', { shop: { name: 'Shop', end: inDays(2) } }))).toEqual([
      ['events', ['A', 'B']],
      ['endgame', ['Tower']],
      ['weekly', ['W']],
      ['seasonal', ['S']],
      ['other', ['Bonus']],
      ['shops', ['Shop: Over']],
    ])
  })
  it('has a shop that restocks near its reset, but not shops that are events themselves', () => {
    const shops: EventsConfig = { ...cfg(ev('Outfits', 1, 'shops')), sections: [{ id: 'shops', name: 'Shops' }], resets: [{ name: 'Restock', section: 'shops', day: 12, hour: 4 }] }
    expect(cardParts(openRows(shops, now)).map((p) => [p.id, p.rows.map((r) => r.name)])).toEqual([['shops', ['Restock']]])
    expect(openRows(shops, now - 3 * DAY).map((r) => r.name)).toEqual([])
  })
  it('leaves out empty parts', () => {
    expect(parts(ev('Tower', 2, 'endgame'))).toEqual([['endgame', ['Tower']]])
  })
})

describe('the other lists', () => {
  it('warns on the spending cards about limited events in their last 2 days', () => {
    const rows = openRows(cfg(ev('A', 1.9), ev('B', 2.1), ev('Tower', 1, 'endgame'), ev('Web', 1, 'web')), now)
    expect(endingRows(rows, now).map((r) => r.name)).toEqual(['A'])
  })
  it('lists what is coming up, undated events last', () => {
    const c = cfg(ev('Undated', 30, 'limited', { start: inDays(-1), startUnknown: true }), ev('Second', 30, 'limited', { start: inDays(5) }), ev('First', 30, 'resin', { start: inDays(2) }), ev('Login', 30, 'login', { start: inDays(1) }))
    expect(upcomingRows(c, now).map((r) => r.name)).toEqual(['First', 'Second', 'Undated'])
  })
  it('puts events that end together on one line, limited events only', () => {
    const rows = (...list: GameEvent[]) => openRows(cfg(...list), now)
    const lines = urgentLines([
      { game: 'x', rows: rows(ev('A', 2), ev('B', 2.01), ev('C', 4), ev('W', 1, 'weekly'), ev('Tower', 1, 'endgame'), ev('Over', -1, 'limited', { shop: { name: 'Shop', end: inDays(1) } })) },
      { game: 'y', rows: rows(ev('D', 1), ev('E', 9)) },
    ])
    expect(lines.map((l) => [l.game, l.rows.map((r) => r.name).join('+')])).toEqual([['y', 'D'], ['x', 'A+B'], ['x', 'C'], ['y', 'E']])
  })
  it("keeps the user's order, new games last", () => {
    const games = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
    expect(inOrder(games, []).map((g) => g.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(inOrder(games, ['c', 'gone', 'a']).map((g) => g.id)).toEqual(['c', 'a', 'b', 'd'])
  })
})

describe('cardsPerRow', () => {
  it('keeps rows even without adding any', () => {
    // 1, 2, 3, 2+2, 3+2, 3+3, 3+3+1, 3+3+2, 3+3+3
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => cardsPerRow(n, 3))).toEqual([1, 2, 3, 2, 3, 3, 3, 3, 3])
  })
  it('works for other widths', () => {
    expect([1, 2, 3, 4].map((n) => cardsPerRow(n, 2))).toEqual([1, 2, 2, 2])
    expect([5, 6, 9].map((n) => cardsPerRow(n, 4))).toEqual([3, 3, 3])
    expect(cardsPerRow(0, 3)).toBe(1)
  })
})
