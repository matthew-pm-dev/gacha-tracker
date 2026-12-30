import { describe, expect, it } from 'vitest'
import type { EventsConfig, EventSection, GameEvent } from '../games/events/types'
import { CARD_ROWS, cardsPerRow, cardParts, cardRows, endingRows, endsThisWeek, foldRows, foldsFor, groupRows, inOrder, isNew, markSeen, openRows, shortEventName, swapPlaces, upcomingRows, urgentLines, type CardRow } from './eventcards'
import { withCustom, type CustomEvent } from './customevents'
import { eventSections, markEvent, withPins, type EventMark } from './events'

const DAY = 86_400_000
const now = Date.parse('2030-03-10T12:00:00Z')
const inDays = (d: number) => new Date(now + d * DAY).toISOString()
const ev = (name: string, days: number, section: EventSection = 'limited', more: Partial<GameEvent> = {}): GameEvent => ({ name, section, start: inDays(-10), end: inDays(days), ...more })
const IDS: EventSection[] = ['limited', 'endgame', 'weekly', 'seasonal', 'resin', 'login', 'spending', 'web', 'story', 'longterm']
const cfg = (...list: GameEvent[]): EventsConfig => ({ sections: IDS.map((id) => ({ id, name: id })), serverOffset: -5, resets: [], source: { name: '', url: '' }, list })
const names = (c: EventsConfig, marks: EventMark[] = [], when = now) => openRows(c, when, marks).map((r) => r.name)

describe('endsThisWeek', () => {
  const check = (days: number, more: Partial<GameEvent> = {}) => openRows(cfg(ev('A', days, 'weekly', more)), now).map((r) => endsThisWeek(r, now))
  it('is for the days between 7 days left and the warning colors', () => {
    expect([check(7.1), check(7), check(6.9), check(3.1), check(3), check(0.5)]).toEqual([[false], [false], [true], [true], [false], [false]])
  })
  it('leaves out events without an end date', () => {
    expect(check(0, { end: undefined })).toEqual([false])
  })
  it('follows a mode whose warnings come later than usual', () => {
    const c = cfg()
    c.resets = [{ name: 'Arena', section: 'endgame', rounds: [{ opens: inDays(-4), closes: inDays(2.5) }], warn: { soon: 48, last: 18 } }]
    expect(openRows(c, now).map((r) => endsThisWeek(r, now))).toEqual([true])
    expect(openRows(c, now + DAY).map((r) => endsThisWeek(r, now + DAY))).toEqual([false])
  })
})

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
  it('uses the name made for cards, whole, where there is one', () => {
    const c = cfg(ev('Season missions', 5, 'seasonal', { cardName: 'Deep Sea Expedition: missions' }))
    expect(openRows(c, now).map((r) => [r.name, r.full])).toEqual([['Deep Sea Expedition: missions', 'Deep Sea Expedition: missions']])
    const resets: EventsConfig = { ...cfg(), resets: [{ name: 'Weekly bounty', cardName: 'Bounty: Caves', section: 'weekly', days: 7, from: inDays(-1) }] }
    expect(names(resets)).toEqual(['Bounty: Caves'])
  })
  it('shortens long names at the colon, unless two would look the same', () => {
    expect(shortEventName('Echoes of War: Season of Wariness')).toBe('Echoes of War')
    expect(shortEventName('Tower: Part Two')).toBe('Tower: Part Two')
    expect(names(cfg(ev('Tycoon Simulator: first missions', 1), ev('Tycoon Simulator: other missions', 2)))).toEqual(['Tycoon Simulator: first missions', 'Tycoon Simulator: other missions'])
  })
})

describe('folds', () => {
  const many = (section: EventSection, n: number) => Array.from({ length: n }, (_, i) => ev(`${section} ${i + 1}`, i + 1, section))
  const folds = (max: number, ...list: GameEvent[]) => foldsFor(openRows(cfg(...list), now), now, max)
  it('folds weeklies and seasonal content from three left, end game from four', () => {
    expect(folds(1, ...many('weekly', 2), ...many('seasonal', 2), ...many('endgame', 3), ...many('limited', 9))).toEqual([])
    expect(folds(1, ...many('weekly', 3), ...many('seasonal', 3), ...many('endgame', 4)).sort()).toEqual(['endgame', 'seasonal', 'weekly'])
  })
  it('folds nothing while everything fits', () => {
    const list = [...many('weekly', 3), ...many('seasonal', 5), ...many('limited', 4)]
    expect(folds(12, ...list)).toEqual([])
    expect(folds(11, ...list)).toHaveLength(1)
  })
  it('folds no more than needed, the most time left first', () => {
    const list = [ev('W1', 2, 'weekly'), ev('W2', 2, 'weekly'), ev('W3', 2, 'weekly'), ev('S1', 20, 'seasonal'), ev('S2', 30, 'seasonal'), ev('S3', 0, 'seasonal', { end: undefined })]
    expect(folds(5, ...list)).toEqual(['seasonal'])
    expect(folds(4, ...list)).toEqual(['seasonal'])
    expect(folds(3, ...list)).toEqual(['seasonal', 'weekly'])
  })
  it('counts only what is left', () => {
    const c = cfg(...many('weekly', 3))
    const marks = markEvent([], eventSections(c, now).find((s) => s.id === 'weekly')!.events[0], 'done', now)
    expect(foldsFor(openRows(c, now, marks), now, 1)).toEqual([])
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
  const row = (when: number, marks: EventMark[] = [], shop = false) => eventSections(c, when, marks)[0].events.find((e) => !!e.shopOnly === shop)!
  const done = markEvent([], row(now), 'done', now)
  it('lists the shop by itself once the event is done or over, and shows it near its end', () => {
    expect(row(now, [], true)).toBeUndefined()
    expect(row(now, done).mark).toBe('done')
    expect(row(now, done, true).mark).toBeUndefined()
    expect(names(c, done)).toEqual([])
    expect(names(c, done, now + 4 * DAY)).toEqual(['Shop: Fair'])
    expect(row(now + 4 * DAY, done)).toBeUndefined()
    expect(row(now + 4 * DAY, [], true).mark).toBeUndefined()
  })
  it('marks the shop by itself, and undoes it without undoing the event', () => {
    const both = markEvent(done, row(now, done, true), 'done', now)
    expect(both).toHaveLength(2)
    expect(row(now, both, true).mark).toBe('done')
    expect(names(c, both, now + 4 * DAY)).toEqual([])
    expect(markEvent(both, row(now, both, true), null, now)).toEqual(done)
  })
  it('hides the shop of an ignored event, until that is undone', () => {
    const ignored = markEvent([], row(now), 'ignored', now)
    expect(row(now, ignored, true)).toBeUndefined()
    const shop = row(now + 4 * DAY, ignored, true)
    expect(shop).toMatchObject({ shopOnly: true, mark: 'ignored' })
    expect(markEvent(ignored, shop, null, now)).toEqual([])
  })
})

describe('isNew', () => {
  const HOUR = DAY / 24
  const tower = (days: number, from: number, section: EventSection = 'endgame'): EventsConfig => ({ ...cfg(), resets: [{ name: 'Tower', section, days, from: inDays(from) }] })
  const tagged = (c: EventsConfig, when = now, seen: Parameters<typeof isNew>[2] = []) => openRows(c, when).filter((r) => isNew(r, when, seen)).map((r) => r.name)
  it('is for the first 24 hours of a round', () => {
    const c = tower(42, 0)
    expect([0, 23.9 * HOUR, DAY, 42 * DAY - 1, 42 * DAY].map((t) => tagged(c, now + t).length)).toEqual([1, 1, 0, 0, 1])
  })
  it('only goes on rounds longer than a week', () => {
    expect([7, 8, 14].map((d) => tagged(tower(d, 0)).length)).toEqual([0, 1, 1])
    expect(tagged(tower(7, 0, 'weekly'))).toEqual([])
  })
  it('includes monthly resets and seasons from the saved list, but no limited events', () => {
    const start = inDays(-0.5)
    const c = cfg(ev('Season', 40, 'seasonal', { start }), ev('Endless', 0, 'endgame', { start, end: undefined }), ev('Fishing', 20, 'limited', { start }))
    c.resets = [{ name: 'Monthly', day: 10, hour: 4 }]
    expect(tagged(c).sort()).toEqual(['Endless', 'Monthly', 'Season'])
  })
  it('goes away once seen, and is back for the next round', () => {
    const c = tower(42, 0)
    const seen = markSeen([], openRows(c, now)[0].event!, now)
    expect(tagged(c, now + HOUR, seen)).toEqual([])
    expect(tagged(c, now + 42 * DAY, seen)).toEqual(['Tower'])
    expect(markSeen(seen, { ...openRows(c, now)[0].event!, name: 'Other', start: inDays(42) }, now + 42 * DAY)).toHaveLength(1)
  })
  it('is on a fold for as long as something in it is new', () => {
    const start = inDays(-0.5)
    const c = cfg(ev('A', 40, 'endgame', { start }), ev('B', 40, 'endgame', { start }), ev('C', 20, 'endgame'))
    const [fold] = foldRows(openRows(c, now), ['endgame'], now)
    const event = (name: string) => openRows(c, now).find((r) => r.name === name)!.event!
    const one = markSeen([], event('A'), now)
    expect([isNew(fold, now, []), isNew(fold, now, one), isNew(fold, now, markSeen(one, event('B'), now))]).toEqual([true, true, false])
  })
})

describe('cardRows', () => {
  const many = (days: number, n: number, section?: EventSection) => Array.from({ length: n }, (_, i) => ev(`${days}-${i}`, days, section))
  const card = (...list: GameEvent[]) => cardRows(openRows(cfg(...list), now), now)
  it('stops at its size and counts the rest', () => {
    const { rows, more, moreSoon } = card(...many(9, CARD_ROWS + 2))
    expect([rows.length, more, moreSoon]).toEqual([CARD_ROWS, 2, 0])
  })
  it('goes past it for what ends within 7 days, in any section', () => {
    const { rows, more } = card(...many(6, CARD_ROWS), ev('Tower', 6.9, 'endgame'), ...many(9, 2))
    expect([rows.length, more]).toEqual([CARD_ROWS + 1, 2])
  })
  it('always has folds and bonuses, and counts a fold as one row', () => {
    const list = openRows(cfg(...many(9, 7), ...many(20, 3, 'seasonal'), ev('Double drops', 12, 'resin')), now)
    const { rows, more } = cardRows(foldRows(list, ['seasonal'], now), now, { rows: 4, fixed: false })
    expect(rows.map((r) => r.name)).toEqual(['9-0', '9-1', 'Double drops', 'Seasonal (3 left)'])
    expect(more).toBe(5)
  })
  it('shows what just started over, however much time it has left', () => {
    const rows = openRows(cfg(...many(6, 2), ...many(9, 5), ev('Tower', 42, 'endgame', { start: inDays(-0.5) })), now)
    const on = (size: number, fixed: boolean, when = now) => cardRows(rows, when, { rows: size, fixed }).rows.map((r) => r.name)
    expect(on(4, false)).toEqual(['6-0', '6-1', '9-0', 'Tower'])
    expect(on(3, true)).toEqual(['6-0', '6-1', 'Tower'])
    expect(on(2, true)).toEqual(['6-0', '6-1'])
    expect(on(4, false, now + DAY)).not.toContain('Tower')
  })
  it('always shows stamina bonuses, even past a fixed size', () => {
    const { rows, more } = cardRows(openRows(cfg(...many(2, 6), ev('Double drops', 12, 'resin')), now), now, { rows: 2, fixed: true })
    expect(rows).toHaveLength(2)
    expect(rows.map((r) => r.name)).toContain('Double drops')
    expect(more).toBe(5)
  })
  it('never goes past a fixed size, and says when that leaves out something ending soon', () => {
    const { rows, more, moreSoon } = cardRows(openRows(cfg(...many(6, 5), ...many(9, 2)), now), now, { rows: 4, fixed: true })
    expect([rows.length, more, moreSoon]).toEqual([4, 3, 1])
  })
  it('has pinned events even then, from any section, started or not', () => {
    const list = [...many(6, 5), ev('Login', 39, 'login'), ev('Next', 40, 'limited', { start: inDays(9) })]
    const c = withPins(cfg(...list), ['login Login', 'limited Next'])
    const { rows } = cardRows(openRows(c, now), now, { rows: 1, fixed: true })
    expect(rows.map((r) => [r.name, r.status])).toEqual([['Login', 'live'], ['Next', 'upcoming']])
    expect(urgentLines([{ game: 'x', rows: openRows(c, now) }]).flatMap((l) => l.rows.map((r) => r.name))).not.toContain('Next')
  })
  it('keeps pinned events out of folds', () => {
    const c = withPins(cfg(...many(6, 4, 'weekly')), ['weekly 6-2'])
    expect(foldRows(openRows(c, now), ['weekly'], now).map((r) => r.name)).toEqual(['6-2', 'Weeklies (3 left)'])
  })
})

describe('long-term bonuses', () => {
  const day = (d: number) => inDays(d).slice(0, 10)
  const versions: [string, string][] = [['1.0', day(-20)], ['1.1', day(20)], ['1.2', day(62)]]
  const rows = (when: number, ...list: GameEvent[]) => openRows({ ...cfg(...list), patchTime: 'T12:00:00Z' }, when, [], versions)
  const many = (n: number, section?: EventSection) => Array.from({ length: n }, (_, i) => ev(`${section} ${i}`, 15, section))
  it('show from the start of the patch they end in', () => {
    const roots = ev('Roots', 61.9, 'longterm')
    expect(rows(now, roots)).toEqual([])
    expect(rows(now + 19.9 * DAY, roots)).toEqual([])
    expect(rows(now + 20 * DAY, roots).map((r) => r.name)).toEqual(['Roots'])
  })
  it('only show for the last 3 days when it is not known which patch that is', () => {
    expect(names(cfg(ev('Roots', 10, 'longterm')))).toEqual([])
    expect(names(cfg(ev('Roots', 2.9, 'longterm')))).toEqual(['Roots'])
    expect(rows(now, ev('No end', 0, 'longterm', { end: undefined }))).toEqual([])
  })
  it('are the first to go when the card is full, even when others end later', () => {
    const open = rows(now, ev('Roots', 10, 'longterm'), ...many(3))
    expect(cardRows(open, now, { rows: 4, fixed: false }).rows.map((r) => r.name)).toContain('Roots')
    const { rows: shown, more } = cardRows(open, now, { rows: 3, fixed: false })
    expect([shown.map((r) => r.name).includes('Roots'), shown.length, more]).toEqual([false, 3, 1])
  })
  it('go before anything is folded for them', () => {
    const open = rows(now, ev('Roots', 10, 'longterm'), ...many(3, 'weekly'))
    expect(foldsFor(open, now, 3)).toEqual([])
    expect(foldsFor(open, now, 2)).toEqual(['weekly'])
  })
  it('get a place before events that end sooner in their last 7 days, even with a fixed size', () => {
    const soon = Array.from({ length: 3 }, (_, i) => ev(`Soon ${i}`, 1))
    const shown = (days: number) => cardRows(rows(now, ev('Roots', days, 'longterm'), ...soon), now, { rows: 2, fixed: true }).rows.map((r) => r.name)
    expect(shown(6.9)).toEqual(['Soon 0', 'Roots'])
    expect(shown(7.1)).toEqual(['Soon 0', 'Soon 1'])
  })
  it('stay within their last 7 days, or when pinned', () => {
    const one = { rows: 1, fixed: false }
    expect(cardRows(rows(now, ev('Roots', 6, 'longterm'), ...many(3)), now, one).rows.map((r) => r.name)).toEqual(['Roots'])
    const pinned = withPins(cfg(ev('Roots', 100, 'longterm'), ...many(3)), ['longterm Roots'])
    expect(cardRows(openRows(pinned, now), now, one).rows.map((r) => r.name)).toEqual(['Roots'])
  })
})

describe('the main story', () => {
  const list = [ev('Soon', 1), ev('Later', 5), ev('Quest', 30, 'story', { stays: true })]
  it('is always there and on top, however short the card is', () => {
    const { rows } = cardRows(groupRows(openRows(cfg(...list), now), now), now, { rows: 1, fixed: true })
    expect(cardParts(rows).map((p) => [p.id, p.rows.map((r) => r.name)])).toEqual([['story', ['Quest']]])
    expect(cardParts(openRows(cfg(...list), now))[0].id).toBe('story')
  })
  it('goes once done, and later ones too when always ignored', () => {
    const story = (name: string) => cfg(ev(name, 1, 'story', { series: 'Main story' }))
    const event = eventSections(story('Quest'), now).find((s) => s.id === 'story')!.events[0]
    expect(names(story('Quest'), markEvent([], event, 'done', now))).toEqual([])
    expect(names(story('Next'), markEvent([], event, 'done', now))).toEqual(['Next'])
    expect(names(story('Next'), markEvent([], event, 'always', now))).toEqual([])
  })
  it('only counts as ending when something goes away', () => {
    const ending = (more: Partial<GameEvent>) => endingRows(openRows(cfg(ev('Quest', 1, 'story', more)), now), now).length
    expect([ending({}), ending({ stays: true })]).toEqual([1, 0])
  })
})

describe('entries that are part of an event', () => {
  const list = [ev('A', 5), ev('Tower', 12, 'endgame'), ev('Login', 9, 'login')]
  const part = (of: number, more: Partial<CustomEvent> = {}): CustomEvent => ({ id: 'a', name: 'Hard mode', overview: 'event', start: inDays(0), link: { section: list[of].section, name: list[of].name, start: list[of].start }, ...more })
  const groups = (customs: CustomEvent[], marks: EventMark[] = []) => groupRows(openRows(withCustom({ cfg: cfg(...list) }, customs, now), now, marks), now)
  const mark = (name: string, m: 'done') => markEvent([], eventSections(cfg(...list), now).flatMap((s) => s.events).find((e) => e.name === name)!, m, now)
  const shape = (rows: CardRow[]) => rows.map((r) => [r.name, r.context, (r.subs ?? []).map((s) => s.name)])
  it('are under it', () => {
    expect(shape(groups([part(1)]))).toEqual([['A', undefined, []], ['Tower', undefined, ['Hard mode']]])
  })
  it('bring it along when it is done, without counting it', () => {
    const rows = groups([part(1)], mark('Tower', 'done'))
    expect(shape(rows)).toEqual([['A', undefined, []], ['Tower', 'done', ['Hard mode']]])
    expect(cardRows(rows, now, { rows: 2, fixed: true }).more).toBe(0)
    expect(cardParts(rows).map((p) => p.id)).toEqual(['events', 'endgame'])
  })
  it('bring it along when it is not on the Overview by itself', () => {
    expect(shape(groups([part(2, { overview: true })]))).toContainEqual(['Login', 'other', ['Hard mode']])
  })
  it('move it up when they end first, and are shown or left out together', () => {
    const rows = groups([part(1, { end: inDays(1) })])
    expect(shape(rows)[0]).toEqual(['Tower', undefined, ['Hard mode']])
    expect(cardRows(rows, now, { rows: 1, fixed: true })).toMatchObject({ rows: [{ name: 'A' }], more: 2 })
  })
  it('say what they are part of where they stand alone', () => {
    const rows = openRows(withCustom({ cfg: cfg(...list) }, [part(0)], now), now)
    expect(rows.map((r) => r.full)).toContain('Hard mode (A)')
  })
  it('count for a fold, done events do not', () => {
    const weeklies = [ev('W1', 5, 'weekly'), ev('W2', 5, 'weekly')]
    const c = withCustom({ cfg: cfg(...weeklies) }, [part(0, { link: { section: 'weekly', name: 'W1', start: inDays(-10) } })], now)
    const done = markEvent([], eventSections(c, now).flatMap((s) => s.events).find((e) => e.name === 'W1')!, 'done', now)
    expect(foldsFor(groupRows(openRows(c, now), now), now, 1)).toEqual(['weekly'])
    expect(foldRows(groupRows(openRows(c, now, done), now), ['weekly'], now)[0].name).toBe('Weeklies (2 left)')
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

describe('swapPlaces', () => {
  it('trades two cards and leaves the rest', () => {
    expect(swapPlaces(['1', '2', '3', '4'], '4', 1)).toEqual(['1', '4', '3', '2'])
    expect(swapPlaces(['1', '2', '3', '4'], '1', 2)).toEqual(['3', '2', '1', '4'])
  })
  it('changes nothing on its own place', () => {
    expect(swapPlaces(['1', '2', '3'], '2', 1)).toEqual(['1', '2', '3'])
  })
})
