import { expect, it } from 'vitest'
import { closeNotice, getNotices, setNotice } from './notices'

const texts = () => getNotices().map((n) => n.text)

it('keeps the last three messages, and each one once', () => {
  for (const t of ['a', 'b', 'c', 'd']) setNotice(t)
  expect(texts()).toEqual(['b', 'c', 'd'])
  const before = getNotices()[0].id
  setNotice('b')
  expect(texts()).toEqual(['c', 'd', 'b'])
  expect(getNotices()[2].id).not.toBe(before) // its time starts over
  closeNotice(getNotices()[1].id)
  expect(texts()).toEqual(['c', 'b'])
})
