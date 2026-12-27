import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { equipOrder, likelyName, pieceKey, setCounts, type PieceFacts } from '../calc/loadouts'
import { genshinGear as cfg } from '../games/gear/genshin'
import { exportData, importData, parseBackup } from './backup'
import { db } from './db'
import { applyShared, deleteLoadout, restoreLoadout, saveLoadout } from './loadouts'

const piece = (slot: string, set: string, cr = 3.9): PieceFacts => ({
  slot, set, main: 'hp', stars: 5, substats: [{ id: 'cr', value: cr }, { id: 'cd', value: 7.8 }, { id: 'atk', value: 19 }, { id: 'em', value: 23 }],
})
const save = (character: string, name: string, pieces: PieceFacts[], id?: string) => saveLoadout('genshin', { id, character, name }, pieces)
const builds = () => db.loadouts.toArray()

beforeEach(async () => {
  await Promise.all([db.gear.clear(), db.loadouts.clear(), db.snapshots.clear()])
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

  it('deletes a build with the pieces only it had, and brings them back', async () => {
    await save('Amber', 'One', [piece('flower', 'A'), piece('plume', 'A')])
    await save('Lisa', 'Two', [piece('flower', 'A')])
    const gone = await deleteLoadout((await db.loadouts.filter((l) => l.name === 'One').first())!)
    expect(await db.gear.count()).toBe(1)
    await restoreLoadout(gone)
    expect([await db.gear.count(), await db.loadouts.count()]).toEqual([2, 2])
  })

  it('is part of backups, and older backups still work', async () => {
    await save('Amber', 'One', [piece('flower', 'A')])
    const [json, before] = [await exportData(), await builds()]
    await db.loadouts.clear()
    await importData(json)
    expect(await builds()).toEqual(before)
    expect(await db.gear.count()).toBe(1)
    const old = parseBackup(JSON.stringify({ app: 'gacha-tracker', format: 6, exportedAt: '', purchases: [], customItems: [], settings: [], banners: [], pulls: [] }))
    expect([old.gear, old.loadouts]).toEqual([[], []])
  })
})

describe('build details', () => {
  const four = [piece('flower', 'Off'), piece('plume', 'Main'), piece('sands', 'Main'), piece('goblet', 'Main'), piece('circlet', 'Main')]
  it('goes through the pieces of the big set first', () => {
    expect(setCounts(four)).toEqual([['Main', 4], ['Off', 1]])
    expect(equipOrder(cfg, four)).toEqual(['plume', 'sands', 'goblet', 'circlet', 'flower'])
  })
  it('takes the name read most often', () => {
    expect(likelyName(['Amber', 'Arnber', 'Amber'])).toBe('Amber')
    expect(likelyName([])).toBe('')
  })
  it('sees a rerolled piece as another one', () => {
    expect(pieceKey(piece('flower', 'A'))).not.toBe(pieceKey(piece('flower', 'A', 3.5)))
  })
})
