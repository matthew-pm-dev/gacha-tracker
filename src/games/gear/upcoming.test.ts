import { expect, it } from 'vitest'
import { withUpcoming } from './upcoming'

it('marks who is only announced, until they are out', () => {
  expect(withUpcoming([{ name: 'Old' }], [{ name: 'Soon' }])).toEqual([{ name: 'Old' }, { name: 'Soon', upcoming: true }])
  expect(withUpcoming([{ name: 'Old' }, { name: 'Soon' }], [{ name: 'Soon' }])).toEqual([{ name: 'Old' }, { name: 'Soon' }])
})
