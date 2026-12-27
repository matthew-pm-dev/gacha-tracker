import list from './hsr.json'
import saved from './hsr-rounds.json'
import { cycleFromRounds, type Round } from './rounds'
import type { CycleReset, EventsConfig, GameEvent } from './types'

// The daily job fills in everything that changes per patch: events, seasons and end game rounds.
// See "HSR" in docs/EVENTS.md.

/** What no source says: season dates as the game itself shows them. */
const SEASONS: Record<string, Pick<GameEvent, 'start' | 'end'>> = {
  // The end of 5.0. The two before it also ended with the x.0 patch.
  'Divergent Universe Arcadian Chronicles': { start: '2026-03-25T11:00:00+08:00', end: '2027-03-17T06:00:00+08:00' },
}

/** Any Monday: weekly content starts over then, at 04:00 server time. */
const WEEKLY = { section: 'weekly', days: 7, from: '2026-12-21T04:00:00-05:00' } as const

const rounds = saved as Round[]
const mode = (name: string, reward: string, within?: CycleReset['within'], firstStart?: string): CycleReset[] => {
  const cycle = cycleFromRounds(name, 42, rounds, firstStart)
  return cycle ? [{ ...cycle, reward, within }] : []
}
const latest = (name: string) => rounds.filter((r) => r.name === name).sort((a, b) => Date.parse(b.end) - Date.parse(a.end))[0]?.end
/** Isee's Odyssey takes over Pure Fiction's place in the rotation when that ends for good. */
const HANDOVER = latest('Pure Fiction') ?? '2027-02-22T04:00:00-05:00'
const isee = rounds.filter((r) => r.name === "Isee's Odyssey").sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0]

/** By importance: Currency Wars has something new every patch. */
const seasonalOrder = (e: GameEvent) => (e.name === 'Currency Wars' ? 1 : 2)

export const hsrEvents: EventsConfig = {
  sections: [
    { id: 'story', name: 'Main story' },
    { id: 'limited', name: 'In-game limited events' },
    { id: 'endgame', name: 'End game resets' },
    { id: 'weekly', name: 'Weekly content' },
    { id: 'seasonal', name: 'Seasonal content' },
    { id: 'resin', name: 'Double drops and Trailblaze Power bonuses' },
    { id: 'login', name: 'Log-in rewards' },
    { id: 'spending', name: 'Spending rewards' },
    { id: 'web', name: 'Web events' },
  ],
  serverOffset: -5,
  patchTime: 'T06:00:00+08:00',
  resets: [
    ...mode('Apocalyptic Shadow', '900 Stellar Jade'),
    ...mode('Memory of Chaos', '900 Stellar Jade'),
    ...mode('Pure Fiction', '900 Stellar Jade', { end: HANDOVER }),
    ...mode("Isee's Odyssey", 'Up to 1,000 Stellar Jade', { start: isee?.start ?? HANDOVER }, HANDOVER),
    { ...WEEKLY, name: 'Weekly roguelike points', order: 1, reward: 'Currency Wars or Divergent Universe' },
    { ...WEEKLY, name: 'Echo of War', order: 2, reward: '3 boss runs' },
  ],
  source: { name: 'Honkai: Star Rail Wiki', url: 'https://honkai-star-rail.fandom.com/wiki/Events' },
  list: (list as GameEvent[]).map((e) => (e.section === 'seasonal' ? { ...e, ...SEASONS[`${e.name} ${e.reward ?? ''}`.trim()], order: seasonalOrder(e) } : e)),
}
