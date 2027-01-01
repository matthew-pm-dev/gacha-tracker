import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import type { CustomSet } from '../calc/customsets'
import type { PieceFacts } from '../calc/loadouts'
import { deleteBeta, deleteReleasedBeta, saveTeam, setAdvanced, setBetaMode, tagBuild, tagPieces, tagTeam } from './beta'
import { exportData, importData } from './backup'
import { movePieces } from './customsets'
import { db } from './db'
import { addToRoster, saveLoadout } from './loadouts'
import { getGameSetting, getGlobalSetting, setGameSetting } from './settings'

const piece = (slot: string, set: string, cr = 3.9): PieceFacts => ({ slot, set, main: 'hp', stars: 5, substats: [{ id: 'cr', value: cr }] })
const save = (name: string, pieces: PieceFacts[], beta: boolean, id?: string, character = 'Amber') => saveLoadout('genshin', { id, character, name }, pieces, beta)
const build = async (name: string) => (await db.loadouts.filter((l) => l.name === name).first())!
const names = async () => (await db.loadouts.toArray()).map((l) => l.name).sort()
const tags = async () => Object.fromEntries((await db.gear.toArray()).map((p) => [`${p.slot} ${p.set}`, !!p.beta]))
const own = (name: string, beta?: boolean): CustomSet => ({ id: name, name, pieces: { flower: `${name} Flower` }, style: 'ember', beta })

beforeEach(async () => {
  await Promise.all([db.gear.clear(), db.loadouts.clear(), db.roster.clear(), db.snapshots.clear(), db.settings.clear()])
})

it('tags only what is new in beta mode', async () => {
  await save('Live', [piece('flower', 'A')], false)
  await save('New', [piece('flower', 'A'), piece('plume', 'B')], true)
  expect(await tags()).toEqual({ 'flower A': false, 'plume B': true })
  expect([(await build('Live')).beta, (await build('New')).beta]).toEqual([undefined, true])
})

it('leaves a live build alone and changes a beta copy', async () => {
  await save('Main', [piece('flower', 'A'), piece('plume', 'A')], false)
  const live = await build('Main')
  expect(await save('Main', [piece('flower', 'B'), piece('plume', 'A')], true, live.id)).toEqual([])
  expect(await build('Main')).toEqual(live)
  const copy = await build('Main (beta)')
  expect(copy.pieces.plume).toBe(live.pieces.plume)
  await save('Main (beta)', [piece('flower', 'C'), piece('plume', 'A')], true, copy.id)
  expect(await names()).toEqual(['Main', 'Main (beta)'])
  expect(await tags()).toEqual({ 'flower A': false, 'plume A': false, 'flower C': true })
})

it('only offers a change to builds of the same kind', async () => {
  await save('One', [piece('flower', 'A')], false)
  await save('Two', [piece('flower', 'A')], false, undefined, 'Lisa')
  await save('Test', [piece('flower', 'A')], true)
  const changes = await save('One', [piece('flower', 'B')], false, (await build('One')).id)
  expect(changes.flatMap((c) => c.in.map((l) => l.name))).toEqual(['Two'])
})

it('takes the tag off what is saved again without beta mode', async () => {
  await save('Test', [piece('flower', 'A')], true)
  await addToRoster('genshin', 'Amber', true)
  await save('Live', [piece('flower', 'A')], false)
  await addToRoster('genshin', 'Amber')
  expect(await tags()).toEqual({ 'flower A': false })
  expect((await db.roster.toArray())[0].beta).toBeUndefined()
})

it('tags a build with the artifacts no live build has', async () => {
  await save('One', [piece('flower', 'A'), piece('plume', 'A')], false)
  await save('Two', [piece('flower', 'A')], false)
  await tagBuild(await build('One'), true)
  expect(await tags()).toEqual({ 'flower A': false, 'plume A': true })
  await tagBuild(await build('One'), false)
  expect(await tags()).toEqual({ 'flower A': false, 'plume A': false })
})

it('does not tag an artifact that a live build has, until that build is beta too', async () => {
  await save('One', [piece('flower', 'A'), piece('plume', 'A')], false)
  await save('Two', [piece('flower', 'A')], false)
  await tagBuild(await build('One'), true)
  const { flower } = (await build('Two')).pieces
  expect((await tagPieces([flower], true)).map((l) => l.name)).toEqual(['Two'])
  expect(await tags()).toEqual({ 'flower A': false, 'plume A': true })
  await tagBuild(await build('Two'), true)
  expect(await tags()).toEqual({ 'flower A': true, 'plume A': true })
  expect(await tagPieces([flower], false)).toEqual([])
  expect(await tags()).toEqual({ 'flower A': false, 'plume A': true })
})

it('keeps one live when a beta artifact becomes the same one', async () => {
  await save('Test', [piece('flower', 'A')], true)
  await save('Live', [piece('flower', 'B')], false)
  await movePieces('genshin', [(await build('Live')).pieces.flower], 'A')
  expect(await tags()).toEqual({ 'flower A': false })
})

it('deletes all beta data and nothing else, after a restore point', async () => {
  await setGameSetting('genshin', 'betaMode', true)
  await setGameSetting('genshin', 'customSets', [own('B', true), own('C')])
  await save('Live', [piece('flower', 'A')], false)
  await addToRoster('genshin', 'Amber')
  await save('Test', [piece('flower', 'A'), piece('plume', 'B')], true, undefined, 'Lisa')
  await addToRoster('genshin', 'Lisa', true)
  await deleteBeta('genshin')
  expect(await names()).toEqual(['Live'])
  expect(await tags()).toEqual({ 'flower A': false })
  expect((await db.roster.toArray()).map((r) => r.character)).toEqual(['Amber'])
  expect((await getGameSetting('genshin', 'customSets')).map((s) => s.name)).toEqual(['C'])
  expect(await getGameSetting('genshin', 'betaMode')).toBe(false)
  expect(await db.snapshots.count()).toBe(1)
})

it('keeps a live team when it is changed in beta mode, and deletes only beta teams', async () => {
  const teams = () => getGameSetting('genshin', 'teams')
  const live = { id: 't', name: 'Main', members: ['Amber'] }
  expect(await saveTeam('genshin', live, ['Amber'], false)).toBe(false)
  expect(await saveTeam('genshin', { ...live, members: ['Amber', 'Lisa'] }, ['Lisa'], true)).toBe(true)
  expect(await saveTeam('genshin', { id: 'n', name: 'New', members: ['Lisa'] }, [], true)).toBe(false)
  expect((await teams()).map((t) => [t.name, t.members.length, !!t.beta, t.column])).toEqual([['New', 1, true, 0], ['Main', 1, false, 0], ['Main (beta)', 2, true, 1]])
  await deleteBeta('genshin')
  expect(await teams()).toEqual([{ ...live, column: 0 }])
  expect((await db.roster.toArray()).map((r) => r.character)).toEqual(['Amber'])
})

it('makes the characters of a team live with it', async () => {
  const team = { id: 't', name: 'Test', members: ['Lisa'] }
  const lisa = async () => (await db.roster.toArray())[0].beta
  await saveTeam('genshin', team, ['Lisa'], true)
  expect(await lisa()).toBe(true)
  await tagTeam('genshin', team, false)
  expect(await lisa()).toBeUndefined()
  expect((await getGameSetting('genshin', 'teams'))[0].beta).toBeUndefined()
  await tagTeam('genshin', team, true)
  expect((await getGameSetting('genshin', 'teams'))[0].beta).toBe(true)
})

it('deletes the beta artifacts of a set that is out, and merges the live ones', async () => {
  const set = own('Newe', true)
  await setGameSetting('genshin', 'customSets', [set])
  await save('Only', [piece('flower', 'Newe', 1)], true)
  await save('Some', [piece('flower', 'Newe', 1), piece('plume', 'A')], true)
  await save('Live', [piece('flower', 'Newe', 2)], false)
  await deleteReleasedBeta('genshin', { to: { name: 'New', pieces: {} }, own: [set], from: ['Newe'] })
  expect(await names()).toEqual(['Live', 'Some'])
  expect(await tags()).toEqual({ 'flower New': false, 'plume A': true })
  expect(await getGameSetting('genshin', 'customSets')).toEqual([])
})

it('remembers when beta mode was first turned on, until the beta data is deleted', async () => {
  await setBetaMode('genshin', true)
  const since = await getGameSetting('genshin', 'betaSince')
  expect(since).toBeTruthy()
  await new Promise((r) => setTimeout(r, 5))
  await setBetaMode('genshin', false)
  await setBetaMode('genshin', true)
  expect(await getGameSetting('genshin', 'betaSince')).toBe(since)
  await deleteBeta('genshin')
  expect(await getGameSetting('genshin', 'betaSince')).toBeNull()
})

it('shows advanced features to new users, with beta mode off', async () => {
  expect(await getGlobalSetting('advanced')).toBe(true)
  expect(await getGameSetting('genshin', 'betaMode')).toBe(false)
})

it('ends beta mode with advanced features, and keeps the data', async () => {
  await setAdvanced(true)
  await setBetaMode('genshin', true)
  await save('Test', [piece('flower', 'A')], true)
  await setAdvanced(false)
  await setAdvanced(true)
  expect(await getGlobalSetting('advanced')).toBe(true)
  expect(await getGameSetting('genshin', 'betaMode')).toBe(false)
  expect(await tags()).toEqual({ 'flower A': true })
})

it('keeps the tags in backups', async () => {
  await save('Test', [piece('flower', 'A')], true)
  await addToRoster('genshin', 'Amber', true)
  const file = await exportData()
  await db.gear.clear()
  await importData(file)
  expect([(await db.gear.toArray())[0].beta, (await db.loadouts.toArray())[0].beta, (await db.roster.toArray())[0].beta]).toEqual([true, true, true])
})
