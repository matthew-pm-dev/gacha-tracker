import { describe, expect, it } from 'vitest'
import { currentRound } from '../../calc/events'
import { cycleFromRounds } from './rounds'

const at = (day: string) => `${day}T09:00:00.000Z`
// A normal round, a short one, and the one after it.
const rounds = [
  { name: 'Mode', start: at('2030-01-07'), end: at('2030-02-18') },
  { name: 'Mode', start: at('2030-02-18'), end: at('2030-03-25') },
  { name: 'Mode', start: at('2030-03-25'), end: at('2030-05-06') },
]
const round = (day: string) => currentRound(cycleFromRounds('Mode', 42, rounds)!, Date.parse(at(day)))

describe('cycleFromRounds', () => {
  it('follows the announced rounds, short ones too', () => {
    expect(round('2030-01-08')).toMatchObject({ start: at('2030-01-07'), end: at('2030-02-18') })
    expect(round('2030-03-24')).toMatchObject({ start: at('2030-02-18'), end: at('2030-03-25') })
    expect(round('2030-03-26')).toMatchObject({ start: at('2030-03-25'), end: at('2030-05-06') })
  })
  it('counts on from the last one', () => {
    expect(round('2030-05-07')).toMatchObject({ start: at('2030-05-06'), end: at('2030-06-17') })
  })
  it('uses a first start for a mode without rounds yet', () => {
    expect(cycleFromRounds('New', 42, rounds, at('2030-05-06'))).toEqual({ name: 'New', days: 42, from: at('2030-05-06'), moved: [] })
    expect(cycleFromRounds('New', 42, rounds)).toBeUndefined()
  })
})
