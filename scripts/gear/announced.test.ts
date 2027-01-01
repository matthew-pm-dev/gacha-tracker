import { describe, expect, it } from 'vitest'
import { introduced, isWho, nextAnnounced } from './announced.ts'
import { announcedDetails } from './genshin-parse.ts'

const patch = { version: '9.1', start: '2030-01-01' }
const post = { name: 'Newcomer', element: 'Hydro', day: '2030-01-05', art: 'https://x.hoyolab.com/a.jpg' }
const run = (o: Partial<Parameters<typeof nextAnnounced>[0]>) => nextAnnounced({ before: [], posts: [post], released: [], patch, today: '2030-01-06', ...o })
const soon = run({}).list
const nextPatch = { version: '9.2', start: '2030-02-12' }

describe('reading an announcement', () => {
  const text = (element: string) => `<p>"A quote"</p><b>◆ Name: New&#39;comer</b><p>◆ Title: Some Title</p><p>◆ Of Somewhere</p><p>◆ ${element}</p><p>◆ Constellation: Some Stars</p>`
  it('finds the name, and the element under any label', () => {
    for (const label of ['Vision', 'Gnosis', 'Moon Wheel', '???']) expect(introduced(text(`${label}: Hydro`))).toEqual({ name: "New'comer", element: 'Hydro' })
    expect(introduced(text('Vision: ???'))).toEqual({ name: "New'comer" })
    expect(introduced(text('Vision: Hydro').replaceAll('◆ ', '◆'))).toEqual({ name: "New'comer", element: 'Hydro' })
  })
  it('passes over other posts', () => {
    expect(introduced('<p>Happy birthday! ◆ Name: Someone ◆ Place: Somewhere</p>')).toBeNull()
    expect(introduced('en-us')).toBeNull()
  })
})

describe('who is upcoming', () => {
  it('takes who was announced since the patch came out', () => {
    expect(run({})).toEqual({ list: [{ name: 'Newcomer', element: 'Hydro', announced: '2030-01-05', art: post.art }], problems: [] })
    expect(run({ posts: [{ ...post, day: '2029-12-31' }] }).list).toEqual([])
  })
  it('keeps them until they are out, also in the second half of their patch', () => {
    expect(run({ before: soon, posts: [], patch: nextPatch, today: '2030-02-20' })).toEqual({ list: soon, problems: [] })
    expect(run({ before: soon, posts: [], patch: nextPatch, today: '2030-02-20', released: [{ name: 'Newcomer' }] }).list).toEqual([])
    expect(run({ before: soon, posts: null, patch: nextPatch, today: '2030-03-09' }).problems).toHaveLength(1)
  })
  it('keeps everything when the posts cannot be read', () => {
    expect(run({ before: soon, posts: null })).toEqual({ list: soon, problems: [] })
  })
  it('says so when nobody was announced', () => {
    expect(run({ posts: [], today: '2030-01-10' }).problems).toEqual([])
    expect(run({ posts: [], today: '2030-01-16' }).problems).toHaveLength(1)
  })
  it('knows characters who are out under a part of the announced name', () => {
    expect(isWho('Some Middle Newcomer', 'Newcomer')).toBe(true)
    expect(isWho('Newcomers', 'Newcomer')).toBe(false)
    expect(run({ posts: [{ ...post, name: 'Some Middle Newcomer' }], released: [{ name: 'Newcomer' }] }).list).toEqual([])
  })
})

it('takes weapon and rarity from the wiki once they are filled in', () => {
  const page = (content: string) => ({ title: 'X', revisions: [{ slots: { main: { content } } }] })
  expect(announcedDetails(page('|quality = <!--4 / 5-->\n|weapon = <!--Bow-->\n'))).toEqual({})
  expect(announcedDetails(page('|quality = 5\n|weapon = Bow\n'))).toEqual({ weapon: 'Bow', stars: 5 })
  expect(announcedDetails(undefined)).toEqual({})
})
