import { deflateSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { cardTitles, charactersOf, cutAtTop, goneNames, outBy, setsOf, versionsOf, withBuffs } from './parse.ts'

const page = (title: string, content: string) => ({ title, revisions: [{ slots: { main: { content } } }] })

it('reads the names of a set, and passes over other pages', () => {
  const box = "{{Artifact Set Infobox\n|flower = Some Flower\n|plume=\n|circlet = Some&shy; Crown <!-- note -->\n|2pcBonus = x\n}}"
  expect(setsOf([page('Some Set', box), page('Artifact', 'text')])).toEqual([{ name: 'Some Set', pieces: { flower: 'Some Flower', circlet: 'Some Crown' } }])
})
it('knows how rare a set gets and when it came out', () => {
  const box = (more: string) => `{{Artifact Set Infobox\n|circlet = Some Crown\n${more}\n}}\n==Change History==\n{{Change History|Luna I}}`
  const sets = (more: string) => setsOf([page('Some Set', box(more))], [['Luna I', '2025-09-10']])
  expect(sets('|source4.1 = [[A]]\n|source5.1 = [[A]]\n|source5.2 =')).toMatchObject([{ stars: 5, released: '2025-09-10' }])
  expect(sets('|source3.1 = [[A]]\n|source4.1 = [[A]]\n|source5.1 = ')).toMatchObject([{ stars: 4 }])
})
it('notices when a known set is gone or has another name', () => {
  const list = (...names: string[]) => names.map((name) => ({ name }))
  expect(goneNames(list('A', 'B'), list('A', 'B', 'C'))).toEqual([])
  expect(goneNames(list('A', 'B'), list('A', 'Bee', 'C'))).toEqual(['B'])
})
it('sees whether a picture is cut off flat at the top', () => {
  const part = (type: string, data: Buffer) => Buffer.concat([Buffer.from([0, 0, 0, data.length]), Buffer.from(type), data, Buffer.alloc(4)])
  /** One row of pixels that are solid or see-through, saved with one of the PNG's filters. */
  const png = (solid: number[], filter: number, colors = 6) => {
    const row = solid.flatMap((on) => [9, 9, 9, on ? 255 : 0])
    const saved = row.map((v, i) => (v - (i < 4 ? 0 : filter === 1 || filter === 4 ? row[i - 4] : filter === 3 ? row[i - 4] >> 1 : 0)) & 255)
    const head = Buffer.from([0, 0, 0, solid.length, 0, 0, 0, 1, 8, colors, 0, 0, 0])
    return Buffer.concat([Buffer.from([137]), Buffer.from('PNG\r\n\x1a\n', 'latin1'), part('IHDR', head), part('IDAT', deflateSync(Buffer.from([filter, ...saved]))), part('IEND', Buffer.alloc(0))])
  }
  for (const filter of [0, 1, 2, 3, 4]) {
    expect(cutAtTop(png([1, 0, 1, 1, 0], filter), 0, 3)).toBe(true)
    expect(cutAtTop(png([1, 0, 1, 1, 0], filter), 1, 3)).toBe(false) // the first one is out of sight
  }
  expect(() => cutAtTop(png([1], 0, 2), 0, 1)).toThrow('RGBA')
})
it('stops when a name looks wrong', () => {
  expect(() => setsOf([page('Odd', '{{Artifact Set Infobox\n|flower = [[Link]]\n}}')])).toThrow('Odd')
})
it('reads the characters, with one Traveler', () => {
  const box = (element: string, quality = '4') => `{{Character Infobox\n|type = Playable\n<!--Info\n-->|quality = ${quality}\n|weapon = Bow <ref>x</ref>\n|element = ${element}\n}}`
  const pages = [page('Some One', box('Cryo')), page('Traveler', ''), page('Traveler (Geo)', box('Geo')), page('Lumine', box('Geo')), page('A Doll', box('None'))]
  expect(charactersOf(pages)).toEqual([{ name: 'Some One', element: 'Cryo', weapon: 'Bow', stars: 4 }, { name: 'Traveler', stars: 5, weapon: 'Sword' }])
  expect(() => charactersOf([page('Odd', box('Cryo', '7'))])).toThrow('Odd')
})

it('knows when characters came out and were improved', () => {
  const box = (day: string) => `{{Character Infobox\n|quality = 4\n|weapon = Bow\n|element = Cryo\n|releaseDate = ${day}\n}}`
  const talent = (who: string, version: string) => page('X', `{{Talent Infobox\n|character = ${who}\n}}\n==Change History==\n{{Change History|${version}}}`)
  const list = charactersOf([page('Old', box('2020-09-28')), page('New', box('2025-03-01')), page('Soon', box(''))])
  expect(withBuffs(list, [talent('Old', '6.1'), talent('Old', '6.0'), talent('New', '6.0'), talent('Old', '9.9')], [['6.0', '2025-03-01'], ['6.1', '2025-04-01']])).toEqual([
    { name: 'New', element: 'Cryo', weapon: 'Bow', stars: 4, released: '2025-03-01' },
    { name: 'Old', element: 'Cryo', weapon: 'Bow', stars: 4, released: '2020-09-28', buffed: '2025-04-01' },
    { name: 'Soon', element: 'Cryo', weapon: 'Bow', stars: 4 },
  ])
})

it('finds the namecard of each character by name, or the one set by hand', () => {
  const titles = ['Somebody: Some Card', 'Nick: Other Card']
  const byHand = { Nicholas: 'Nick: Other Card', Hero: 'Achievement: Some Deed' }
  expect([...cardTitles(['Somebody', 'Nicholas', 'Hero', 'Newcomer'], titles, byHand)]).toEqual([
    ['Somebody', 'Somebody: Some Card'], ['Nicholas', 'Nick: Other Card'], ['Hero', 'Achievement: Some Deed'],
  ])
})
it('reads the versions of one game', () => {
  const file = "export const VERSIONS = {\n  zzz: [\n    ['1.0', '2024-07-04'],\n  ],\n  genshin: [\n    ['1.0', '2020-09-28'], // ~\n    ['Luna I', '2025-09-10'],\n  ],\n}"
  expect(versionsOf(file, 'genshin')).toEqual([['1.0', '2020-09-28'], ['Luna I', '2025-09-10']])
  expect(() => versionsOf(file, 'hsr')).toThrow()
})

it('only adds characters to the released ones once their day has come', () => {
  const c = (name: string, released?: string) => ({ name, weapon: 'Bow', stars: 4, ...(released && { released }) })
  const list = [c('Out', '2030-01-01'), c('Early', '2030-02-12'), c('Undated'), c('Known')]
  expect(outBy(list, '2030-01-02', ['Known']).map((x) => x.name)).toEqual(['Out', 'Known'])
  expect(outBy(list, '2030-02-12', ['Known']).map((x) => x.name)).toEqual(['Out', 'Early', 'Known'])
})
