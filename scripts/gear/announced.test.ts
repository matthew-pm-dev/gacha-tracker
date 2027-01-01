import { describe, expect, it } from 'vitest'
import { firstPost, introduced, isWho, nextAnnounced } from './announced.ts'
import { announcedDetails } from './genshin-parse.ts'

const patch = { version: '9.1', start: '2030-01-01' }
const post = { name: 'Newcomer', element: 'Hydro', day: '2030-01-05', art: 'https://x.hoyolab.com/a.jpg' }
const run = (o: Partial<Parameters<typeof nextAnnounced>[0]>) => nextAnnounced({ before: [], posts: [post], released: [], patch, today: '2030-01-06', rhythm: { early: 0, secondHalf: 21 }, ...o })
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
  it('can take announcements from before the patch, for games that have them early', () => {
    const rhythm = { early: 14, secondHalf: 30 }
    const early = [{ ...post, day: '2029-12-20' }]
    expect(firstPost(patch.start, rhythm)).toBe('2029-12-18')
    const { list } = run({ posts: early, rhythm })
    expect(list).toHaveLength(1)
    expect(run({ posts: [{ ...post, day: '2029-12-10' }], rhythm }).list).toEqual([])
    // They're for the patch after this one, so nothing is wrong at the end of it. In theirs, they can come out 30 days in.
    expect(run({ before: list, posts: [], rhythm, today: '2030-02-11' }).problems).toEqual([])
    const late = (today: string) => run({ before: list, posts: null, rhythm, patch: nextPatch, today }).problems
    expect(late('2030-03-15')).toEqual([])
    expect(late('2030-03-18')).toHaveLength(1)
  })
  it('can go by exact names', () => {
    const o = { posts: [{ ...post, name: 'Starlit Newcomer' }], released: [{ name: 'Newcomer' }] }
    expect(run(o).list).toEqual([])
    expect(run({ ...o, same: (a, b) => a === b }).list).toHaveLength(1)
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
