import { expect, it } from 'vitest'
import { zzzGear } from '../../src/games/gear/zzz.ts'
import { agentNamed, agentsOf, gameNames, recommendedOf, setsOf, withGameNames } from './zzz-parse.ts'

const page = (title: string, content: string) => ({ title, revisions: [{ slots: { main: { content } } }] })

it('reads the disc sets that have S discs', () => {
  const box = (ranks: string) => `{{Drive Disc Infobox\n|title = x\n|ranks    = ${ranks}\n}}\n{{Change History|1.1}}`
  expect(setsOf([page('Some Metal', box('S;A;B')), page('Old Metal', box('A;B')), page('Drive Disc', 'text')], [['1.1', '2024-08-14']])).toEqual([{ name: 'Some Metal', stars: 4, released: '2024-08-14' }])
  expect(setsOf([page('First Metal', box('S').replace('1.1', '0.13'))], [['1.0', '2024-07-04']])).toMatchObject([{ released: '2024-07-04' }])
  expect(() => setsOf([page('Odd [x]', box('S'))])).toThrow('Odd')
})

const agent = (name: string, short = '') => page(name, `{{Agent Infobox\n|releaseDate = 2025-09-04 10:00:00 GMT+8\n|brief_name = ${short}\n}}`)

it('reads the agents, with attributes of their own counted as the one they belong to', () => {
  const groups = {
    attributes: { Ice: ['First Agent', 'Second Agent'], Frost: ['Second Agent'], Shadow: ['Third Agent'] },
    specialties: { Stun: ['First Agent', 'Third Agent'], Anomaly: ['Second Agent'] },
    ranks: { A: ['First Agent'], S: ['Second Agent', 'Third Agent'] },
  }
  const pages = [agent('Second Agent', '<!--none-->'), agent('First Agent', 'Fir&shy;st'), agent('Third Agent'), page('Agent', 'text')]
  expect(agentsOf(pages, groups, ['Ice'], ['Stun', 'Anomaly'])).toEqual({
    agents: [
      { name: 'First Agent', short: 'First', element: 'Ice', weapon: 'Stun', stars: 3, released: '2025-09-04' },
      { name: 'Second Agent', element: 'Ice', special: 'Frost', weapon: 'Anomaly', stars: 4, released: '2025-09-04' },
    ],
    odd: ['Third Agent (Shadow, Stun, S)'],
  })
})

it('shows Orphie & Magus without the surname, and still knows who that is', () => {
  const wikiName = 'Orphie Magnusson & Magus'
  const { agents } = agentsOf([agent(wikiName, 'Orphie & Magus')], { attributes: { Fire: [wikiName] }, specialties: { Attack: [wikiName] }, ranks: { S: [wikiName] } }, ['Fire'], ['Attack'])
  expect(agents).toMatchObject([{ name: 'Orphie & Magus', full: wikiName }])
  expect(agents[0].short).toBeUndefined()
  expect(agentNamed(agents, 'x', wikiName)).toBe(agents[0])
})

it("finds the sets the game recommends, and who they're for", () => {
  const names = { 1: 'A', 2: 'B', 3: 'C' }
  const of = (...builds: number[][]) => recommendedOf({ name: 'x', fairy_recommend: { alt_build: builds.map((suit_list) => ({ suit_list })) } }, names, ['A', 'B'])
  expect(of([2, 1], [1, 2])).toEqual(['B', 'A'])
  expect(of([3, 1])).toEqual([]) // C isn't on our list
  expect(recommendedOf({ name: 'x' }, names, ['A'])).toEqual([])
  const agents = [{ name: 'Anby Demara', short: 'Anby' }, { name: 'Soldier 0 - Anby' }, { name: 'Piper Wheel', short: 'Piper' }]
  expect(agentNamed(agents, 'Anby', 'Anby Demara')?.name).toBe('Anby Demara')
  expect(agentNamed(agents, 'Soldier 0 - Anby')?.name).toBe('Soldier 0 - Anby')
  expect(agentNamed(agents, 'Piper', 'Piper')?.name).toBe('Piper Wheel')
})

it("prefers the game's short names, then the saved ones, then the wiki's", () => {
  const agents = [{ name: 'Billy Kid' }, { name: 'Starlight - Billy Kid' }, { name: 'Long Nameson', short: 'Nameson' }, { name: 'Pan Whole', short: 'Whole' }, { name: 'Aria' }, { name: 'New Person', short: 'Person' }]
  const game = gameNames(agents, ['Billy', 'Starlight - Billy', 'Nameson', 'Pan Whole', 'Aria', 'Someone Else'])
  expect(game).toEqual({ 'Billy Kid': 'Billy', 'Starlight - Billy Kid': 'Starlight - Billy', 'Long Nameson': 'Nameson', 'Pan Whole': 'Pan Whole', Aria: 'Aria' })
  const named = withGameNames(agents, [], game)
  expect(named.map((a) => a.short)).toEqual(['Billy', 'Starlight - Billy', 'Nameson', 'Pan Whole', undefined, 'Person'])
  // Without the game's: nothing changes, and someone new gets the wiki's.
  expect(withGameNames([...agents, { name: 'Newer Agent', short: 'Newer' }], named, {})).toEqual([...named, { name: 'Newer Agent', short: 'Newer' }])
})

it('has lists that fit together', async () => {
  const [sets, agents] = await Promise.all([zzzGear.sets(), zzzGear.characters()])
  // As seen in the game.
  expect(agents.find((a) => a.name === 'Ellen Joe')?.recommended).toEqual(['Polar Metal', 'Woodpecker Electro'])
  const names = sets.map((s) => s.name)
  expect(agents.flatMap((a) => a.recommended ?? []).filter((s) => !names.includes(s))).toEqual([])
  expect(agents.filter((a) => !zzzGear.elements.includes(a.element!) || !zzzGear.weapons.includes(a.weapon!))).toEqual([])
  expect(new Set(sets.map((s) => s.short)).size).toBe(sets.length)
  const stats = [...zzzGear.mains, ...zzzGear.substats].map((s) => s.id)
  expect(stats.filter((id) => !zzzGear.statIcons[id])).toEqual([])
})
