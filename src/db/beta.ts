// Tagging what's only on the player's beta account, and deleting it. What the tag does is in calc/beta.ts.
import { betaPlan } from '../calc/beta'
import type { Released } from '../calc/customsets'
import { inColumns, putTeam, shorterColumn, teamToSave, type Team } from '../calc/teams'
import { GAMES } from '../games'
import type { GameId } from '../games/types'
import { newId } from '../lib/id'
import { createSnapshot } from './backup'
import { mergeInto, removePieces } from './customsets'
import { db } from './db'
import { addToRoster, dropUnused } from './loadouts'
import { getGameSetting, setGameSetting, setGlobalSetting, updateGameSetting } from './settings'
import type { Loadout } from './types'

const tag = (beta: boolean) => ({ beta: beta || undefined })

export async function setBetaMode(gameId: GameId, on: boolean) {
  if (on) await updateGameSetting(gameId, 'betaSince', (since) => since ?? new Date().toISOString())
  await setGameSetting(gameId, 'betaMode', on)
}

/** Turns advanced features on or off. Off also ends beta mode in every game: coming back months later, nothing should be tagged by accident. */
export async function setAdvanced(on: boolean) {
  await db.transaction('rw', db.settings, async () => {
    await setGlobalSetting('advanced', on)
    if (!on) for (const { id } of GAMES) if (await getGameSetting(id, 'betaMode')) await setGameSetting(id, 'betaMode', false)
  })
}

/** Changes the tag of artifacts. One that a live build has stays live: it would only be missing there. Returns the live builds that were in the way. */
export async function tagPieces(ids: string[], beta: boolean): Promise<Loadout[]> {
  return db.transaction('rw', db.loadouts, db.gear, async () => {
    const live = beta ? await db.loadouts.filter((l) => !l.beta && Object.values(l.pieces).some((id) => ids.includes(id))).toArray() : []
    const kept = new Set(live.flatMap((l) => Object.values(l.pieces)))
    await db.gear.where('id').anyOf(ids.filter((id) => !kept.has(id))).modify((p) => {
      if (beta) p.beta = true
      else delete p.beta
    })
    return live
  })
}

/** Tags a build with its artifacts, but not those that live builds have too. Without the tag, all of its artifacts are live. */
export async function tagBuild(l: Loadout, beta: boolean) {
  await db.transaction('rw', db.loadouts, db.gear, db.roster, async () => {
    await db.loadouts.update(l.id, tag(beta))
    await tagPieces(Object.values(l.pieces), beta)
    if (!beta) await db.roster.where('gameId').equals(l.gameId).filter((r) => r.character === l.character).modify((r) => void delete r.beta)
  })
}

/** Characters in a live team are wanted on the live account too, so they lose the tag. */
const makeLive = (gameId: GameId, characters: string[]) => db.roster.where({ gameId }).filter((r) => !!r.beta && characters.includes(r.character)).modify((r) => void delete r.beta)

/** Tags a team, or makes it a live one. */
export async function tagTeam(gameId: GameId, team: Team, beta: boolean) {
  await db.transaction('rw', db.settings, db.roster, async () => {
    await updateGameSetting(gameId, 'teams', (all) => inColumns(all).map((t) => (t.id === team.id ? { ...t, ...tag(beta) } : t)))
    if (!beta) await makeLive(gameId, team.members)
  })
}

/** Saves a team, a new one on top of the shorter column. `add`: members who aren't on the tab yet. Returns whether a live one was left alone for a beta copy. */
export async function saveTeam(gameId: GameId, team: Team, add: string[], beta: boolean): Promise<boolean> {
  return db.transaction('rw', db.settings, db.roster, async () => {
    for (const name of add) await addToRoster(gameId, name, beta)
    let copied = false
    await updateGameSetting(gameId, 'teams', (saved) => {
      const all = inColumns(saved)
      const next = teamToSave(all, team, beta, newId())
      copied = next.id !== team.id
      return putTeam(all, { ...next, column: next.column ?? shorterColumn(all) })
    })
    if (!beta) await makeLive(gameId, team.members)
    return copied
  })
}

/** Deletes everything with the tag, after a restore point, and turns beta mode off. */
export async function deleteBeta(gameId: GameId) {
  await createSnapshot('Before deleting beta data')
  await db.transaction('rw', db.settings, db.loadouts, db.gear, db.roster, async () => {
    const of = { gameId }
    const [gear, builds, roster, sets, teams] = await Promise.all([db.gear.where(of).toArray(), db.loadouts.where(of).toArray(), db.roster.where(of).toArray(), getGameSetting(gameId, 'customSets'), getGameSetting(gameId, 'teams')])
    const plan = betaPlan({ gear, builds, roster, sets, teams })
    await db.loadouts.bulkDelete(plan.builds.map((l) => l.id))
    await removePieces(gameId, plan.pieces.map((p) => p.id))
    await db.roster.bulkDelete(plan.characters.map((r) => r.id))
    const gone = new Set(plan.sets.map((s) => s.id))
    await updateGameSetting(gameId, 'customSets', (all) => all.filter((s) => !gone.has(s.id)))
    // By column first: without one yet, a team's place depends on the others.
    await updateGameSetting(gameId, 'teams', (all) => inColumns(all).filter((t) => !t.beta))
    await setGameSetting(gameId, 'betaMode', false)
    await setGameSetting(gameId, 'betaSince', null)
  })
}

/** For a set that's out: its beta artifacts didn't come along to the live game, so they go. Beta builds with nothing left go too, and the rest is merged. */
export async function deleteReleasedBeta(gameId: GameId, released: Released) {
  await createSnapshot(`Before deleting beta artifacts of ${released.to.name}`)
  await db.transaction('rw', db.settings, db.loadouts, db.gear, async () => {
    const gone = await db.gear.where({ gameId }).filter((p) => !!p.beta && released.from.includes(p.set)).primaryKeys()
    const had = new Set(gone)
    const touched = await db.loadouts.where({ gameId }).filter((l) => !!l.beta && Object.values(l.pieces).some((id) => had.has(id))).primaryKeys()
    await removePieces(gameId, gone)
    await db.loadouts.where('id').anyOf(touched).filter((l) => !Object.keys(l.pieces).length).delete()
    await dropUnused(gameId)
    await mergeInto(gameId, released)
  })
}
