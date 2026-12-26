import { describe, expect, it } from 'vitest'
import {
  applyOfficialEnds,
  artItems,
  artJob,
  calendarVersions,
  debutPost,
  findGear,
  gearFromItems,
  gearFromPost,
  mergeGear,
  nearestDate,
  officialEnds,
  parseCalendar,
  parseItem,
  toBanners,
  type Banner,
  type Gear,
  type Post,
} from './parse.ts'

// A made-up patch, laid out like the calendar page.
const row = (cols: number, label: string, cells: string, labelSpan = '') =>
  `<div class="relative grid grid-cols-${cols} gap-1"><div class="flex ${labelSpan}"><span></span> <span>${label}</span></div> ${cells}</div>`
const cell = (span: number, text: string) => `<div class="rounded col-span-${span}"><span>${text}</span> <div class="absolute"><img src="x.png"></div></div>`
const weeks = ['Dec 24 - Jan 1', 'Jan 1 - 8', 'Jan8 - 15', 'Jan 15 -22']
const header = `<div class="grid grid-cols-5"><div>Estimated date</div>${weeks.map((w, i) => `<div>WEEK ${i + 1}<br>${w}</div>`).join('')}</div>`
const html = `<select><option value="9.2">9.2</option><option value="9.1">9.1</option></select><div>${[
  header,
  row(5, 'BATTLESUIT SUPPLY A', cell(2, 'Test Knight <br> First ten pulls are free') + cell(2, 'BFD')),
  row(5, 'EQUIPMENT SUPPLY A', '<div></div>' + cell(2, 'Test Knight Equipment')),
  row(5, 'EQUIPMENT SUPPLY B', cell(4, 'Test Knight DLC')),
  row(5, 'ASTRAL OP SUPPLY', cell(1, 'Vita. Every 10 pulls give cards') + cell(1, 'Sena &gt; Youyun') + cell(2, 'Nobody')),
  row(10, 'ASCENSION SUPPLY', '<div class="col-span-3"></div>' + cell(5, 'Test Knight'), 'col-span-2'),
  row(5, 'OUTFIT SUPPLY', cell(2, 'A Dress')),
  header,
  row(5, 'EVENT SUPPLY', cell(4, 'Not a supply')),
].join('')}</div>`

const gear: Gear[] = [
  { suit: 'Test Knight: Dawn', version: '8.0', weapon: 'First Blade', stigmata: ['A (T)', 'A (M)', 'A (B)'], source: 'wiki' },
  { suit: 'Test Knight: Dawn', version: '9.2', weapon: 'New Key', stigmata: ['B (T)'], source: 'wiki' },
]

describe('the calendar page', () => {
  it('reads weeks as dates across the new year; the last week ends the day before the next patch', () => {
    const cal = parseCalendar(html, '2026-12-20')
    expect([cal.start, cal.end]).toEqual(['2026-12-24', '2027-01-21'])
    expect(cal.entries.map((e) => [e.row, e.label.split('\n')[0], e.start, e.end])).toEqual([
      ['BATTLESUIT SUPPLY A', 'Test Knight', '2026-12-24', '2027-01-08'],
      ['BATTLESUIT SUPPLY A', 'BFD', '2027-01-08', '2027-01-21'],
      ['EQUIPMENT SUPPLY A', 'Test Knight Equipment', '2027-01-01', '2027-01-15'],
      ['EQUIPMENT SUPPLY B', 'Test Knight DLC', '2026-12-24', '2027-01-21'],
      ['ASTRAL OP SUPPLY', 'Vita. Every 10 pulls give cards', '2026-12-24', '2027-01-01'],
      ['ASTRAL OP SUPPLY', 'Sena > Youyun', '2027-01-01', '2027-01-08'],
      ['ASTRAL OP SUPPLY', 'Nobody', '2027-01-08', '2027-01-21'],
      ['ASCENSION SUPPLY', 'Test Knight', '2027-01-05', '2027-01-21'], // half-week columns
    ])
    expect(calendarVersions(html)).toEqual(['9.2', '9.1'])
  })

  it('stops when the page looks different, rather than guessing', () => {
    expect(() => parseCalendar('<div>Hello</div>', '2026-12-20')).toThrow('No supply calendar')
    expect(() => parseCalendar(html.replace('Jan8 - 15', 'Mar 8 - 15'), '2026-12-20')).toThrow("don't follow")
    expect(() => parseCalendar(html.replace(/col-span-4/, 'col-span-9'), '2026-12-20')).toThrow('past the last week')
  })

  it('turns entries into banners and lists the ones it can’t place', () => {
    const { banners, skipped } = toBanners(parseCalendar(html, '2026-12-20').entries, '9.2', {
      battlesuits: ['Test Knight: Dawn', 'Behold! Fate-Defying Dragon'],
      astralops: ['Vita', 'Senadina'],
      gear,
    })
    expect(banners.map((b) => [b[0], b[3][0], b[4].length])).toEqual([
      ['battlesuit', 'Test Knight: Dawn', 0],
      ['battlesuit', 'Behold! Fate-Defying Dragon', 0],
      ['equipment', 'First Blade', 3],
      ['equipment', 'New Key', 1],
      ['astralop', 'Vita', 0],
      ['ascension', 'Test Knight: Dawn', 0],
    ])
    expect(skipped).toHaveLength(2)
    expect(skipped[0]).toContain('take turns')
    expect(skipped[1]).toContain('unknown AstralOp')
  })
})

describe('which equipment a label means', () => {
  it('"Equipment" is the debut set, "DLC" the newest Divine Key out by then', () => {
    expect(findGear('Test Knight Equipment', gear, '9.2')?.weapon).toBe('First Blade')
    expect(findGear('Test Knight DLC', gear, '9.2')?.weapon).toBe('New Key')
    expect(findGear('Test Knight DLC', gear, '9.1')?.weapon).toBe('First Blade')
    expect(findGear('New Key\nB set', gear, '9.2')?.weapon).toBe('New Key')
    expect(findGear('Somebody DLC', gear, '9.2')).toBeUndefined()
  })

  it('matches wiki weapon and stigmata pages by the battlesuit they name', () => {
    const page = (kind: string, rest: string) => `{{${kind} Entry\n|rarity = 4\n|version = 9.0\n|obtainSupply = yes\n${rest}`
    const weapon = parseItem('Key', page('Weapon', '|name = Key\n|s1_effect = When equipped by [[Test Knight: Dawn]], more DMG.'))!
    const set = parseItem('Sage', page('Stigmata', '|slotT = Sage (T)<!-- name -->\n|slotM = Sage (M)\n|slotB = Sage (B)\n|slotT_effect = [[Test Knight: Dawn]] equip bonus: more'))!
    expect(gearFromItems([weapon, set])).toEqual([
      { suit: 'Test Knight: Dawn', version: '9.0', weapon: 'Key', stigmata: ['Sage (T)', 'Sage (M)', 'Sage (B)'], source: 'wiki' },
    ])
    expect(parseItem('Other', 'Just a page')).toBeNull()
  })

  it('uses HoYo’s post until the wiki has it, and never overwrites names set by hand with it', () => {
    const post = `After the v9.3 update, the Divine Key "Some Key" and the "Some Song" stigma set will be available in Equipment Supply.\nWhen equipped by Test Knight: Dawn, it does things.`
    const g = gearFromPost(post, ['Other Suit', 'Test Knight: Dawn'])!
    expect(g).toMatchObject({ suit: 'Test Knight: Dawn', version: '9.3', weapon: 'Some Key', source: 'hoyolab' })
    expect(g.stigmata[0]).toBe('Some Song (T)')
    const byHand: Gear = { ...g, stigmata: ['Real Name (T)'], source: 'user' }
    expect(mergeGear([byHand], [g])).toEqual([byHand])
    const wiki: Gear = { ...g, stigmata: ['Wiki Name (T)'], source: 'wiki' }
    expect(mergeGear([byHand], [wiki])).toEqual([wiki])
  })
})

describe('end dates from HoYo', () => {
  it('win over the calendar for supplies from the first day', () => {
    const text = 'After the v9.2 update and until 12:00, FEB 5, 2027, you are guaranteed to get the S-rank AstralOp Vita within 60 AstralOp Supply drops.'
    const ends = officialEnds(text, '9.2', '2026-12-24')
    expect(ends.map((e) => e.end)).toEqual(['2027-02-05'])
    const vita = (start: string, end: string): Banner => ['astralop', start, end, ['Vita'], [], '']
    const { banners, changed } = applyOfficialEnds([vita('2026-12-24', '2027-01-29'), vita('2027-02-10', '2027-02-20')], ends, '2026-12-24')
    expect(banners.map((b) => b[2])).toEqual(['2027-02-05', '2027-02-20'])
    expect(changed).toHaveLength(1)
    expect(officialEnds(text, '9.1', '2026-10-22')).toEqual([])
  })

  it('picks the year nearest to the patch', () => {
    expect(nearestDate('FEB', 5, '2026-12-24')).toBe('2027-02-05')
    expect(nearestDate('Dec', 30, '2027-01-02')).toBe('2026-12-30')
  })
})

describe('banner art', () => {
  const image = (url: string, width = 800, height = 400) => ({ url, width, height })
  const post = (subject: string, date: string, images = [image('title'), image('alone'), image('fight'), image('gear')]): Post => ({ subject, date, images })

  it('needs one picture per item, however often it comes back', () => {
    const b = (type: string, name: string): Banner => [type, '2030-01-01', '2030-01-20', [name], [], '']
    expect(artItems([b('battlesuit', 'Test: Knight'), b('ascension', 'Test: Knight'), b('armament', 'Blade'), b('astralop', 'Vita')])).toEqual([
      { name: 'Test: Knight', kind: 'battlesuit' },
      { name: 'Blade', kind: 'weapon' },
      { name: 'Vita', kind: 'astralop' },
    ])
  })

  it("finds the debut post, not an outfit's or another item's", () => {
    const first = post('New S-rank Battlesuit "Test: Knight" debuts!', '2030-01-01')
    const posts = [
      post('S-rank battlesuit Test: Knight debuts again!', '2031-01-01'),
      first,
      post("Battlesuit Test: Knight's Outfit Coming Soon", '2029-12-01'),
      post('v1.0 Update Announcement', '2029-11-01'),
    ]
    expect(debutPost('Test: Knight', 'battlesuit', posts)).toBe(first)
    expect(debutPost('Test: Knight', 'astralop', posts)).toBeUndefined()
  })

  it('shows a weapon from its panel, or its wiki icon', () => {
    const blade = { name: 'Blade: One', kind: 'weapon' } as const
    expect(artJob(blade, post('x', '2030-01-01'))).toMatchObject({ file: 'blade-one', pictures: [{ url: 'gear', box: 'panel' }, { title: 'Blade One (5) (Icon).png' }] })
    expect(artJob(blade, undefined, ['Some: Song (T)']).pictures).toMatchObject([{ stigmata: ['Some Song (T)'] }])
  })

  it('leaves out pictures with another shape', () => {
    const knight = { name: 'Test: Knight', kind: 'battlesuit' } as const
    expect(artJob(knight, post('x', '2030-01-01')).pictures.map((p) => p.url ?? p.title)).toEqual(['alone', 'Test Knight.png'])
    expect(artJob(knight, post('x', '2030-01-01', [image('title'), image('collage', 800, 600)])).pictures.map((p) => p.url ?? p.title)).toEqual(['Test Knight.png'])
    expect(artJob({ name: 'Vita', kind: 'astralop' }, undefined).pictures.map((p) => p.title)).toEqual(['Vita (AstralOp).png', 'Vita.png'])
  })
})
