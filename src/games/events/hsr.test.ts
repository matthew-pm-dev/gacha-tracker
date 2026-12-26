import { expect, it } from 'vitest'
import { currentRound } from '../../calc/events'
import { hsrEvents } from './hsr'

it("hands Pure Fiction's place over to Isee's Odyssey", () => {
  const running = (iso: string) =>
    hsrEvents.resets.flatMap((r) => ('days' in r && ['Pure Fiction', "Isee's Odyssey"].includes(r.name) && currentRound(r, Date.parse(iso)) ? [r.name] : []))
  const end = hsrEvents.resets.find((r) => r.name === 'Pure Fiction' && 'days' in r) as { within: { end: string } }
  const handover = Date.parse(end.within.end)
  expect(running(new Date(handover - 1).toISOString())).toEqual(['Pure Fiction'])
  expect(running(new Date(handover).toISOString())).toEqual(["Isee's Odyssey"])
})
