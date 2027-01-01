import { expect, it } from 'vitest'
import { zzzGear } from '../../src/games/gear/zzz.ts'
import { agentNamed, agentRecords, agentsOf, announcedAgent, gameNames, recommendedOf, setsOf, withGameNames, withPotential } from './zzz-parse.ts'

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

it('finds when agents were improved, by the skill that awakens', () => {
  const skill = (title: string, who: string, version: string) => page(title, `{{Skill Infobox\n|agent   = ${who}\n}}\n{{Change History|${version}}}`)
  const versions: [string, string][] = [['1.0', '2024-07-04'], ['2.0', '2025-06-06'], ['2.5', '2025-12-30'], ['2.6', '2026-02-06']]
  const agents = [{ name: 'First', released: '2024-07-04' }, { name: 'Short', full: 'Short Whole', released: '2024-07-04' }, { name: 'Trial', released: '2024-07-04' }, { name: 'Later', released: '2024-07-04' }, { name: 'None', released: '2024-07-04' }]
  const skills = [
    skill('Basic Attack (AP)', 'First', '2.0'), skill('Potential Awakening: A (AP)', 'First', '2.5'), skill('Special (AP)', 'First', '2.6'), // the last one is a mistake on the wiki
    skill('Awakened Potential: B (AP)', 'Short Whole', '2.5'),
    skill('Basic Attack: C (AP)', 'Trial', '2.0'),
    skill('Awakened Potential: D (AP)', 'Later', '9.9'), // not out yet
  ]
  expect(withPotential(agents, skills, versions).map((a) => a.buffed)).toEqual(['2025-12-30', '2025-12-30', '2025-06-06', undefined, undefined])
})

it('reads who is announced from the titles of official posts', () => {
  const post = (subject: string, images = ['https://x.hoyolab.com/a.jpg']) => ({ id: '1', subject, day: '2030-01-05', images })
  const names = agentRecords([post('Agent Record | Newcomer '), post('(Catchy) Agent Record | Starlit - Someone'), post('Agent Record 丨 Other')]).map((a) => a.name)
  expect(names).toEqual(['Newcomer', 'Starlit - Someone', 'Other'])
  expect(agentRecords([post('Agent Record | Newcomer', []), post('Happy Birthday, Newcomer | A Present'), post('Newcomer Character Demo')])).toEqual([])
})

it('adds what the wiki has on someone announced', () => {
  const groups = { attributes: { Wind: ['New Comer'], Shadow: ['Odd One'] }, specialties: { Support: ['New Comer'] }, ranks: { S: ['New Comer'] } }
  const of = (name: string, p?: ReturnType<typeof page>) => announcedAgent(name, p, groups, ['Wind'], ['Support'])
  expect(of('New', agent('New Comer', 'New'))).toEqual({ name: 'New Comer', short: 'New', element: 'Wind', weapon: 'Support', stars: 4 })
  expect(of('Odd', agent('Odd One'))).toEqual({ name: 'Odd One' })
  expect(of('New', page('New', 'about something else'))).toEqual({ name: 'New' })
  expect(of('New', undefined)).toEqual({ name: 'New' })
})

it('has lists that fit together', async () => {
  const [sets, all] = await Promise.all([zzzGear.sets(), zzzGear.characters()])
  const agents = all.filter((a) => !a.upcoming)
  // As seen in the game.
  expect(agents.find((a) => a.name === 'Ellen Joe')?.recommended).toEqual(['Polar Metal', 'Woodpecker Electro'])
  const names = sets.map((s) => s.name)
  expect(agents.flatMap((a) => a.recommended ?? []).filter((s) => !names.includes(s))).toEqual([])
  expect(agents.filter((a) => !zzzGear.elements.includes(a.element!) || !zzzGear.weapons.includes(a.weapon!))).toEqual([])
  expect(new Set(sets.map((s) => s.short)).size).toBe(sets.length)
  const stats = [...zzzGear.mains, ...zzzGear.substats].map((s) => s.id)
  expect(stats.filter((id) => !zzzGear.statIcons[id])).toEqual([])
})
