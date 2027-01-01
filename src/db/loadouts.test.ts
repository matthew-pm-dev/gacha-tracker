import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { characterFor, copyName, elementOf, equipOrder, filterCharacters, filterPlan, offered, ownerOf, ownersOf, pieceKey, setCounts, shownName, slotsLeft, sortBuilds, sortRoster, type PieceFacts } from '../calc/loadouts'
import { genshinGear as cfg } from '../games/gear/genshin'
import { addData, exportData, importData, parseBackup } from './backup'
import { db } from './db'
import { getGameSetting, setGameSetting } from './settings'
import type { CustomSet } from '../calc/customsets'
import { deleteCustomSet, fillCustomSet, mergeCustomSet, mergeReleased, movePieces, removePieces, saveCustomSet } from './customsets'
import { addToRoster, applyShared, deleteLoadout, duplicateLoadout, learnRecommended, orderLoadouts, rememberWorn, removeFromRoster, removePiece, renameLoadout, restoreLoadout, saveLoadout, setElement, setLook, setPinned } from './loadouts'

const piece = (slot: string, set: string, cr = 3.9): PieceFacts => ({
  slot, set, main: 'hp', stars: 5, substats: [{ id: 'cr', value: cr }, { id: 'cd', value: 7.8 }, { id: 'atk', value: 19 }, { id: 'em', value: 23 }],
})
const save = (character: string, name: string, pieces: PieceFacts[], id?: string) => saveLoadout('genshin', { id, character, name }, pieces)
const builds = () => db.loadouts.toArray()

beforeEach(async () => {
  await Promise.all([db.gear.clear(), db.loadouts.clear(), db.roster.clear(), db.snapshots.clear()])
})

describe('saving builds', () => {
  it('keeps a piece once, however many builds have it', async () => {
    await save('Amber', 'One', [piece('flower', 'A'), piece('plume', 'A')])
    await save('Lisa', 'Two', [piece('flower', 'A'), piece('plume', 'B')])
    expect(await db.gear.count()).toBe(3)
    const [a, b] = [await db.loadouts.filter((l) => l.name === 'One').first(), await db.loadouts.filter((l) => l.name === 'Two').first()]
    expect(a!.pieces.flower).toBe(b!.pieces.flower)
  })

  it('says which other builds had a replaced piece, and can change them too', async () => {
    await save('Amber', 'One', [piece('flower', 'A')])
    await save('Lisa', 'Two', [piece('flower', 'A')])
    const one = (await db.loadouts.filter((l) => l.name === 'One').first())!
    const changes = await save('Amber', 'One', [piece('flower', 'A', 10.5)], one.id)
    expect(changes.map((c) => [c.slot, c.in.map((l) => l.name)])).toEqual([['flower', ['Two']]])
    expect(await db.gear.count()).toBe(2)
    await applyShared('genshin', changes)
    expect(new Set((await builds()).map((l) => l.pieces.flower)).size).toBe(1)
    expect((await db.gear.toArray()).map((g) => g.substats[0].value)).toEqual([10.5])
    expect(await save('Amber', 'Renamed', [piece('flower', 'A', 10.5)], one.id)).toEqual([])
  })

  it('duplicates a build, which can then be changed on its own', async () => {
    await save('Amber', 'One', [piece('flower', 'A'), piece('plume', 'A')])
    await duplicateLoadout((await builds())[0], 'One (1)')
    const copy = (await builds()).find((l) => l.name === 'One (1)')!
    await renameLoadout(copy!, 'Two')
    await save('Amber', 'Two', [piece('flower', 'A', 10.5), piece('plume', 'A')], copy.id)
    const [one, two] = ['One', 'Two'].map(async (n) => (await builds()).find((l) => l.name === n)!)
    expect((await one).pieces.plume).toBe((await two).pieces.plume)
    expect((await one).pieces.flower).not.toBe((await two).pieces.flower)
    expect(await db.gear.count()).toBe(3)
  })

  it('deletes a build with the pieces only it had, and brings them back', async () => {
    await save('Amber', 'One', [piece('flower', 'A'), piece('plume', 'A')])
    await save('Lisa', 'Two', [piece('flower', 'A')])
    const gone = await deleteLoadout((await db.loadouts.filter((l) => l.name === 'One').first())!)
    expect(await db.gear.count()).toBe(1)
    await restoreLoadout(gone)
    expect([await db.gear.count(), await db.loadouts.count()]).toEqual([2, 2])
  })

  it('removes a piece from one build only, and puts it back', async () => {
    await save('Lisa', 'Main', [piece('flower', 'A'), piece('plume', 'A')])
    await save('Amber', 'One', [piece('flower', 'A')])
    const lisa = async () => (await builds()).find((l) => l.name === 'Main')!
    const undo = await removePiece(await lisa(), 'flower')
    await removePiece(await lisa(), 'plume')
    expect((await lisa()).pieces).toEqual({})
    expect((await builds()).find((l) => l.name === 'One')!.pieces).toHaveProperty('flower')
    expect(await db.gear.count()).toBe(1)
    await restoreLoadout(undo)
    expect(Object.keys((await lisa()).pieces)).toEqual(['flower', 'plume'])
    expect(await db.gear.count()).toBe(2)
  })

  it('keeps the order the player gave them, with new ones last', async () => {
    for (const name of ['One', 'Two', 'Three']) await save('Amber', name, [piece('flower', 'A')])
    const names = async () => sortBuilds(await builds()).map((l) => l.name)
    const [one, two, three] = ['One', 'Two', 'Three'].map((n) => async () => (await builds()).find((l) => l.name === n)!)
    // Saved in the same millisecond here, which never happens by hand.
    for (const [i, get] of [one, two, three].entries()) await db.loadouts.update((await get()).id, { createdAt: `2026-01-0${i + 1}`, updatedAt: '2026-01-05' })
    expect(await names()).toEqual(['One', 'Two', 'Three'])
    await orderLoadouts([(await three()).id, (await one()).id, (await two()).id])
    expect(await names()).toEqual(['Three', 'One', 'Two'])
    expect((await one()).updatedAt).toBe('2026-01-05')
    // Changing a build doesn't move it, and a duplicate comes last.
    await save('Amber', 'Three', [piece('flower', 'B')], (await three()).id)
    await duplicateLoadout(await three(), 'Three (1)')
    expect(await names()).toEqual(['Three', 'One', 'Two', 'Three (1)'])
    await importData(await exportData())
    expect(await names()).toEqual(['Three', 'One', 'Two', 'Three (1)'])
  })

  it('is part of backups, and older backups still work', async () => {
    await save('Amber', 'One', [piece('flower', 'A')])
    await addToRoster('genshin', 'Lisa')
    const [json, before] = [await exportData(), await builds()]
    await db.loadouts.clear()
    await db.roster.clear()
    await importData(json)
    expect(await builds()).toEqual(before)
    expect(await db.gear.count()).toBe(1)
    expect((await db.roster.toArray()).map((r) => r.character)).toEqual(['Lisa'])
    const old = parseBackup(JSON.stringify({ app: 'gacha-tracker', format: 6, exportedAt: '', purchases: [], customItems: [], settings: [], banners: [], pulls: [] }))
    expect([old.gear, old.loadouts, old.roster]).toEqual([[], [], []])
  })
})

describe('build details', () => {
  const four = [piece('flower', 'Off'), piece('plume', 'Main'), piece('sands', 'Main'), piece('goblet', 'Main'), piece('circlet', 'Main')]
  it('goes through the pieces of the big set first', () => {
    expect(setCounts(four)).toEqual([['Main', 4], ['Off', 1]])
    expect(equipOrder(cfg, four)).toEqual(['plume', 'sands', 'goblet', 'circlet', 'flower'])
  })
  it('says what to filter for, all sets of two or more at once', () => {
    expect(filterPlan(cfg, four)).toMatchObject({ sets: [{ set: 'Main', slots: ['plume', 'sands', 'goblet', 'circlet'] }], off: [{ set: 'Off', slot: 'flower' }] })
    const two = [piece('flower', 'A'), piece('plume', 'B'), piece('sands', 'A'), piece('goblet', 'C'), piece('circlet', 'B')]
    expect(filterPlan(cfg, two)).toMatchObject({ sets: [{ set: 'A', slots: ['flower', 'sands'] }, { set: 'B', slots: ['plume', 'circlet'] }], off: [{ set: 'C', slot: 'goblet' }] })
    expect(equipOrder(cfg, two)).toEqual(['flower', 'plume', 'sands', 'circlet', 'goblet'])
    expect(equipOrder(cfg, [piece('circlet', 'B'), piece('flower', 'A')])).toEqual(['flower', 'circlet'])
  })
  it('leaves the order of the slots to the player, but for single pieces', () => {
    const left = (...done: string[]) => slotsLeft(cfg, four, (s) => done.includes(s))
    expect(left()).toEqual(['plume', 'sands', 'goblet', 'circlet'])
    expect(left('goblet', 'sands')).toEqual(['plume', 'circlet'])
    expect(left('plume', 'sands', 'goblet', 'circlet')).toEqual(['flower'])
    expect(left('plume', 'sands', 'goblet', 'circlet', 'flower')).toEqual([])
    expect(slotsLeft(cfg, [piece('flower', 'A'), piece('sands', 'B')], () => false)).toEqual(['flower', 'sands'])
  })
  it('suggests a name for a duplicate', () => {
    expect(copyName('Main', ['Main'])).toBe('Main (1)')
    expect(copyName('Main (1)', ['Main', 'Main (1)'])).toBe('Main (2)')
    expect(copyName('Main', ['Main', 'Main (2)'])).toBe('Main (1)')
  })
  it('sees a rerolled piece as another one', () => {
    expect(pieceKey(piece('flower', 'A'))).not.toBe(pieceKey(piece('flower', 'A', 3.5)))
  })
})

describe('characters', () => {
  const list = [{ name: 'Amber', element: 'Pyro', weapon: 'Bow', stars: 4 }, { name: 'Kujou Sara', element: 'Electro', weapon: 'Bow', stars: 4 }, { name: 'Lisa', element: 'Electro', weapon: 'Catalyst', stars: 4 }]
  it('are found by a name with a letter read wrong', () => {
    expect(characterFor(list, 'Lisa')?.name).toBe('Lisa')
    expect(characterFor(list, 'Kujou Sars')?.name).toBe('Kujou Sara')
    expect(characterFor(list, 'My Own Name')).toBeUndefined()
  })
  it('can be searched and filtered', () => {
    const names = (f: Parameters<typeof filterCharacters>[1]) => filterCharacters(list, f).map((c) => c.name)
    expect(names({ text: ' SAR' })).toEqual(['Kujou Sara'])
    expect(names({ text: '', elements: ['Electro'] })).toEqual(['Kujou Sara', 'Lisa'])
    expect(names({ text: '', elements: ['Electro'], weapons: ['Bow'] })).toEqual(['Kujou Sara'])
    expect(names({ text: '', elements: ['Electro', 'Pyro'] })).toEqual(['Amber', 'Kujou Sara', 'Lisa'])
    expect(names({ text: '', elements: ['Electro', 'Pyro'], weapons: ['Bow'] })).toEqual(['Amber', 'Kujou Sara'])
    expect(names({ text: '', elements: [], weapons: [] })).toHaveLength(3)
  })
  it('are on the roster once', async () => {
    await addToRoster('genshin', 'Lisa')
    await addToRoster('genshin', 'Lisa')
    expect(await db.roster.count()).toBe(1)
    await removeFromRoster('genshin', 'Lisa')
    expect(await db.roster.count()).toBe(0)
  })
  it('keep their pin and recommended substats when added again', async () => {
    await setPinned('genshin', 'Lisa', true)
    await learnRecommended('genshin', 'Lisa', { cr: true, hp: false })
    await learnRecommended('genshin', 'Lisa', { hp: true })
    await addToRoster('genshin', 'Lisa')
    expect(await db.roster.toArray()).toMatchObject([{ character: 'Lisa', pinned: true, recommended: { cr: true, hp: true } }])
  })
  it('can be removed with their builds, but not with pieces others use', async () => {
    await saveLoadout('genshin', { character: 'Lisa', name: 'One' }, [piece('flower', 'A'), piece('plume', 'A')])
    await saveLoadout('genshin', { character: 'Amber', name: 'One' }, [piece('flower', 'A')])
    await removeFromRoster('genshin', 'Lisa', await db.loadouts.filter((l) => l.character === 'Lisa').toArray())
    expect((await db.loadouts.toArray()).map((l) => l.character)).toEqual(['Amber'])
    expect((await db.gear.toArray()).map((g) => g.slot)).toEqual(['flower'])
  })
  it('are shown and sorted by their short name, except who keeps the whole one', () => {
    const roster = [{ name: 'Alexandra Long', short: 'Rina' }, { name: 'Mona' }, { name: 'Zoe Whole', short: 'Abe' }]
    const settings = { elements: [], buffs: {}, fullNames: ['Zoe Whole'] }
    expect(sortRoster(roster, 'name', settings).map((c) => shownName(c, settings))).toEqual(['Mona', 'Rina', 'Zoe Whole'])
  })

  it('come favorites first, then the newest or last improved', () => {
    const roster = [
      { name: 'Old', released: '2020-01-01' },
      { name: 'Improved', released: '2020-01-01', buffed: '2025-01-01' },
      { name: 'New', released: '2024-01-01' },
      { name: 'By hand', released: '2020-01-01' },
      { name: 'Favorite', released: '2019-01-01', pinned: true },
    ].map((c) => ({ pinned: false, last: '', ...c }))
    const names = (by: 'new' | 'name') => sortRoster(roster, by, { elements: [], buffs: { 'By hand': '2026-01-01' } }).map((c) => c.name)
    expect(names('new')).toEqual(['Favorite', 'By hand', 'Improved', 'New', 'Old'])
    expect(names('name')).toEqual(['Favorite', 'By hand', 'Improved', 'New', 'Old'])
  })
})

it('sorts the new characters of a patch before the ones it buffed', () => {
  const list = [
    { name: 'Aged', released: '2020-09-28', buffed: '2026-07-01' },
    { name: 'By hand', released: '2021-01-01' },
    { name: 'Second half', released: '2026-07-22' },
    { name: 'Star', released: '2026-07-01' },
    { name: 'Before', released: '2026-06-09' },
  ]
  expect(sortRoster(list, 'new', { elements: [], buffs: { 'By hand': '2026-07-01' } }).map((c) => c.name)).toEqual(['Second half', 'Star', 'Aged', 'By hand', 'Before'])
})

it('finds a character who was announced with a longer name', () => {
  const list = [{ name: 'Flins' }, { name: 'Lisa' }]
  expect(characterFor(list, 'Kyryll Chudomirovich Flins')?.name).toBe('Flins')
  expect(characterFor([{ name: 'Kyryll Chudomirovich Flins' }, { name: 'Lisa' }], 'Flins')?.name).toBe('Kyryll Chudomirovich Flins')
  expect(characterFor(list, 'Somebody Else')).toBeUndefined()
})

it('offers characters who are not out only when asked, as the newest', () => {
  const list = [{ name: 'Star', released: '2026-07-01' }, { name: 'Soon', upcoming: true }]
  expect(offered(list, false).map((c) => c.name)).toEqual(['Star'])
  expect(sortRoster(offered(list, true), 'new', { elements: [], buffs: {} }).map((c) => c.name)).toEqual(['Soon', 'Star'])
})

it('keeps teams in backups, and adds missing ones from another device', async () => {
  const mine = { id: 't1', name: 'Mine', members: ['Amber', 'Lisa'] }
  await setGameSetting('genshin', 'teams', [mine])
  const file = await exportData()
  await setGameSetting('genshin', 'teams', [{ ...mine, name: 'Renamed' }, { ...mine, id: 't2', name: 'New' }])
  await addData(file)
  await addData(file)
  expect((await getGameSetting('genshin', 'teams')).map((t) => t.name)).toEqual(['Renamed', 'New'])
  await setGameSetting('genshin', 'teams', [])
  await addData(file)
  expect(await getGameSetting('genshin', 'teams')).toEqual([{ ...mine, column: 0 }])
  await setGameSetting('genshin', 'teams', [])
  await importData(file)
  expect(await getGameSetting('genshin', 'teams')).toEqual([mine])
})

describe('someone who can change their element', () => {
  const adaptive = cfg.adaptive.Traveler
  it('comes with any element, as the newest of the picked ones', () => {
    const list = [{ name: 'Traveler', element: 'Geo', adaptive }, { name: 'Amber', element: 'Pyro', adaptive: undefined }]
    const shown = (...elements: string[]) => filterCharacters(list, { text: '', elements }).map((c) => `${c.name} ${c.element}`)
    expect(shown('Anemo')).toEqual(['Traveler Anemo'])
    expect(shown('Hydro', 'Pyro')).toEqual(['Traveler Pyro', 'Amber Pyro'])
    expect(shown('Pyro', 'Cryo')).toEqual(['Traveler Cryo', 'Amber Pyro'])
    expect(shown()).toEqual(['Traveler Geo', 'Amber Pyro'])
    expect([...adaptive.elements].sort()).toEqual([...cfg.elements].sort())
  })

  it('has good substats that exist', () => {
    expect(adaptive.goodSubstats.filter((id) => !cfg.substats.some((s) => s.id === id))).toEqual([])
  })

  it('is as new as the element shown', () => {
    const list = [
      { name: 'Traveler', released: '2020-09-28', adaptive },
      { name: 'Between', element: 'Dendro', released: '2024-01-01' },
      { name: 'Later', element: 'Cryo', released: '2024-02-01' },
    ]
    const names = (element?: string) => sortRoster(list.map((c) => (c.adaptive ? { ...c, element } : c)), 'new', cfg).map((c) => c.name)
    expect(names('Cryo')).toEqual(['Traveler', 'Later', 'Between'])
    expect(names('Dendro')).toEqual(['Later', 'Between', 'Traveler'])
    expect(names()).toEqual(['Later', 'Between', 'Traveler'])
    expect(Object.keys(adaptive.released)).toEqual(adaptive.elements)
    const dates = Object.values(adaptive.released)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('has builds and recommended substats for each', async () => {
    await saveLoadout('genshin', { character: 'Traveler', name: 'Old' }, [piece('flower', 'A')])
    await saveLoadout('genshin', { character: 'Traveler', element: 'Pyro', name: 'Main' }, [piece('flower', 'A')])
    const [old, main] = ['Old', 'Main'].map((n) => builds().then((l) => l.find((b) => b.name === n)!))
    expect([ownerOf(await old), ownerOf(await main)]).toEqual(['Traveler', 'Traveler (Pyro)'])
    await orderLoadouts([(await main).id, (await old).id])
    await renameLoadout(await old, 'Old', 'Cryo')
    await renameLoadout(await main, 'Best')
    await duplicateLoadout(await main, 'Main', 'Geo')
    // Swapping a piece keeps the element.
    await saveLoadout('genshin', { id: (await main).id, character: 'Traveler', name: 'Best' }, [piece('flower', 'B')])
    expect((await builds()).map((b) => `${b.name} ${b.element} ${b.order}`).sort()).toEqual(['Best Pyro 0', 'Main Geo undefined', 'Old Cryo undefined'])
    await learnRecommended('genshin', 'Traveler', { cr: true }, 'Pyro')
    await learnRecommended('genshin', 'Traveler', { em: true }, 'Geo')
    await learnRecommended('genshin', 'Traveler', { cd: true }, 'Pyro')
    await setElement('genshin', 'Traveler', 'Geo')
    await setLook('genshin', 'Traveler', 'Lumine')
    const kept = { element: 'Geo', look: 'Lumine', recommendedFor: { Pyro: { cr: true, cd: true }, Geo: { em: true } } }
    expect(await db.roster.get('genshin:Traveler')).toMatchObject(kept)
    const file = await exportData()
    await Promise.all([db.roster.clear(), db.loadouts.clear()])
    await importData(file)
    expect(await db.roster.get('genshin:Traveler')).toMatchObject(kept)
    expect((await builds()).map((b) => b.element).sort()).toEqual(['Cryo', 'Geo', 'Pyro'])
  })

  it('still loads a backup from before', async () => {
    await saveLoadout('genshin', { character: 'Traveler', name: 'Old' }, [piece('flower', 'A')])
    const file = JSON.stringify({ ...JSON.parse(await exportData()), format: 10 })
    await db.loadouts.clear()
    await importData(file)
    expect((await builds()).map((b) => [b.name, b.element])).toEqual([['Old', undefined]])
    // It counts as the one everyone starts with. Nobody else gets an element.
    const [old] = await builds()
    expect([elementOf(old, cfg.adaptive.Traveler), elementOf({ element: 'Pyro' }, cfg.adaptive.Traveler), elementOf(old)]).toEqual(['Anemo', 'Pyro', undefined])
  })
})

describe('custom sets', () => {
  const mine: CustomSet = { id: 's1', name: 'Mine', pieces: { flower: 'Madeup Blossom' }, style: 'tide' }
  beforeEach(() => setGameSetting('genshin', 'customSets', []))
  const sets = () => getGameSetting('genshin', 'customSets')

  it('takes the saved artifacts along when a set is renamed', async () => {
    await saveCustomSet('genshin', mine)
    await save('Amber', 'One', [piece('flower', 'Mine'), piece('plume', 'Other')])
    await saveCustomSet('genshin', { ...mine, name: 'Renamed' })
    expect((await db.gear.toArray()).map((g) => g.set).sort()).toEqual(['Other', 'Renamed'])
    expect(await sets()).toEqual([{ ...mine, name: 'Renamed' }])
    await deleteCustomSet('genshin', { id: 's1', name: 'Renamed' })
    expect(await sets()).toEqual([])
    expect(await db.gear.count()).toBe(2)
  })

  it('can take their artifacts out of all builds when they are deleted', async () => {
    await saveCustomSet('genshin', mine)
    await save('Amber', 'One', [piece('flower', 'Mine'), piece('plume', 'Other')])
    await save('Lisa', 'Two', [piece('flower', 'Mine')])
    await save('Lisa', 'Three', [piece('flower', 'Other')])
    await deleteCustomSet('genshin', mine, true)
    expect(Object.fromEntries((await builds()).map((l) => [l.name, Object.keys(l.pieces)]))).toEqual({ One: ['plume'], Two: [], Three: ['flower'] })
    expect((await db.gear.toArray()).map((g) => g.set)).toEqual(['Other', 'Other'])
    expect(await sets()).toEqual([])
  })

  it('get a piece added, but never replaced, by themselves', async () => {
    await saveCustomSet('genshin', mine)
    await fillCustomSet('genshin', 's1', { slot: 'plume', name: 'Madeup Feather' })
    await fillCustomSet('genshin', 's1', { slot: 'flower', name: 'Another' })
    expect((await sets())[0].pieces).toEqual({ flower: 'Madeup Blossom', plume: 'Madeup Feather' })
  })

  it('knows whose builds have an artifact, each character once', async () => {
    await save('Lisa', 'Main', [piece('flower', 'Gone')])
    await save('Amber', 'One', [piece('flower', 'Gone')])
    await save('Amber', 'Two', [piece('flower', 'Gone'), piece('plume', 'Gone')])
    const all = await builds()
    expect(ownersOf(all, all[0].pieces.flower)).toEqual([{ owner: 'Amber', builds: expect.arrayContaining(['One', 'Two']) }, { owner: 'Lisa', builds: ['Main'] }])
    expect(ownersOf(all, 'nothing')).toEqual([])
  })

  const setOf = async () => Object.fromEntries(await Promise.all((await builds()).map(async (l) => [l.name, Object.fromEntries(await Promise.all(Object.entries(l.pieces).map(async ([slot, id]) => [slot, (await db.gear.get(id))!.set])))])))
  const idsOf = async (set: string) => (await db.gear.toArray()).filter((g) => g.set === set).map((g) => g.id)

  it('moves artifacts to another set, and joins one that is there already', async () => {
    await save('Amber', 'One', [piece('flower', 'Gone'), piece('plume', 'Gone', 10.5)])
    await save('Lisa', 'Two', [piece('flower', 'Real')])
    await movePieces('genshin', await idsOf('Gone'), 'Real')
    expect(await setOf()).toEqual({ One: { flower: 'Real', plume: 'Real' }, Two: { flower: 'Real' } })
    expect(await db.gear.count()).toBe(2)
    await removePieces('genshin', [(await builds())[0].pieces.flower])
    expect(Object.values(await setOf()).flatMap((p) => Object.keys(p as object))).toEqual(['plume'])
  })

  it('merges a set into another one', async () => {
    await saveCustomSet('genshin', mine)
    await saveCustomSet('genshin', { id: 's2', name: 'Second', pieces: { flower: 'Its own', plume: 'Only here' }, style: 'dusk' })
    await save('Amber', 'One', [piece('flower', 'Second')])
    await mergeCustomSet('genshin', (await sets())[1], 'Mine')
    expect(await setOf()).toEqual({ One: { flower: 'Mine' } })
    expect(await sets()).toEqual([{ ...mine, pieces: { flower: 'Madeup Blossom', plume: 'Only here' } }])
  })

  it('merges into the real set once that is out, after a restore point', async () => {
    const own = { ...mine, name: 'Makers set' }
    await saveCustomSet('genshin', own)
    await save('Amber', 'One', [piece('flower', 'Makers set'), piece('plume', 'Other'), piece('sands', 'Gone'), piece('goblet', 'Maker Set')])
    await mergeReleased('genshin', { to: { name: "Maker's Set", pieces: {} }, own: [own], from: ['Makers set', 'Maker Set'] })
    expect(await setOf()).toEqual({ One: { flower: "Maker's Set", plume: 'Other', sands: 'Gone', goblet: "Maker's Set" } })
    expect(await sets()).toEqual([])
    expect(await db.snapshots.count()).toBe(1)
  })

  it('are in backups, and come along when adding a file', async () => {
    await saveCustomSet('genshin', mine)
    const file = await exportData()
    await setGameSetting('genshin', 'customSets', [])
    await addData(file)
    expect(await sets()).toEqual([mine])
    await setGameSetting('genshin', 'customSets', [])
    await importData(file)
    expect(await sets()).toEqual([mine])
  })
})

describe('equipping', () => {
  beforeEach(() => db.settings.clear())
  it('remembers who wears what, but not in backups', async () => {
    await rememberWorn('genshin', { id: 'p', slot: 'flower' }, 'Amber')
    await rememberWorn('genshin', { id: 'p', slot: 'flower' }, 'Lisa')
    expect((await getGameSetting('genshin', 'justEquipped')).map((w) => w.by)).toEqual(['Lisa'])
    const file = await exportData()
    expect(file).not.toContain('justEquipped')
    await importData(file)
    expect(await getGameSetting('genshin', 'justEquipped')).toHaveLength(1)
  })
  it('uses the beta copy of a build in the teams that have the live one', async () => {
    await save('Amber', 'Main', [piece('flower', 'A')])
    const [{ id }] = await builds()
    await setGameSetting('genshin', 'teams', [{ id: 't', name: 'T', members: ['Amber'], builds: [id], beta: true }])
    await saveLoadout('genshin', { id, character: 'Amber', name: 'Main' }, [piece('flower', 'B')], true)
    const copy = (await builds()).find((b) => b.beta)!
    expect((await getGameSetting('genshin', 'teams'))[0].builds).toEqual([copy.id])
  })
})
