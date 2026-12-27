import { expect, it } from 'vitest'
import { GAMES } from '..'
import { saysNothing } from './names'

it('spots names that say nothing by themselves', () => {
  expect(['Season commissions', 'Weekly Bounty', 'Limited-Time Event', 'Special missions: Part 2'].map(saysNothing)).toEqual([true, true, true, true])
  expect(['Auction Tycoon: season missions', 'Weekly bosses', 'Spiral Abyss', 'Special Visitor', '活动'].filter(saysNothing)).toEqual([])
})

// The daily job checks the lists it writes itself.
it('has a name for the Overview for every reset that needs one', () => {
  expect(GAMES.flatMap((g) => g.events?.resets ?? []).filter((r) => saysNothing(r.name) && !r.cardName).map((r) => r.name)).toEqual([])
})
