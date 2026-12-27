import { expect, it } from 'vitest'
import { setsOf } from './parse.ts'

const page = (title: string, content: string) => ({ title, revisions: [{ slots: { main: { content } } }] })

it('reads the names of a set, and passes over other pages', () => {
  const box = "{{Artifact Set Infobox\n|flower = Some Flower\n|plume=\n|circlet = Some&shy; Crown <!-- note -->\n|2pcBonus = x\n}}"
  expect(setsOf([page('Some Set', box), page('Artifact', 'text')])).toEqual([{ name: 'Some Set', pieces: { flower: 'Some Flower', circlet: 'Some Crown' } }])
})
it('stops when a name looks wrong', () => {
  expect(() => setsOf([page('Odd', '{{Artifact Set Infobox\n|flower = [[Link]]\n}}')])).toThrow('Odd')
})
