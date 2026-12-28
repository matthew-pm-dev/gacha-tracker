import { expect, it } from 'vitest'
import { findDemanding } from './busy.ts'

it('finds games by name and other apps by their memory', () => {
  expect(findDemanding('StarRail\t4600\r\nBH3\t300\r\nVideoEditor\t2500\r\nNotepad\t40\r\n')).toEqual(['StarRail', 'BH3', 'VideoEditor'])
})

it('leaves out browsers and chat apps, however big', () => {
  expect(findDemanding('brave\t3000\nclaude\t1500\nDiscord\t1200\n')).toEqual([])
})

it('lists an app with several windows once, and copes with nothing', () => {
  expect(findDemanding('VideoEditor\t2500\nVideoEditor\t1800')).toEqual(['VideoEditor'])
  expect(findDemanding('')).toEqual([])
})
