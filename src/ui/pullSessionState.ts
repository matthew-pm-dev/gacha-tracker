import { useEffect, useState } from 'react'
import { bannerType, isStandard } from '../calc/pulls'
import { correctedRuns, newRun, pickUp, type BannerChoice } from '../calc/session'
import { createSnapshot } from '../db/backup'
import { db } from '../db/db'
import type { Banner, Pull } from '../db/types'
import { getGame } from '../games'
import { loadPullData, type PullData } from '../games/pulldata'
import type { GameConfig, GameId, PullConfig } from '../games/types'
import { todayISO } from '../lib/dates'
import { newId } from '../lib/id'

// State for live pull logging: the game's built-in lists, the open session, starting a run.

/** Brings saved runs in line with the built-in banner lists, after a mistake in those was corrected. */
function correctSavedRuns(gameId: GameId, data: PullData): Promise<void> {
  // Two views can ask at once: share one go, so there's only one restore point.
  const running = correcting.get(gameId) ?? applyCorrections(gameId, data).finally(() => correcting.delete(gameId))
  correcting.set(gameId, running)
  return running
}
const correcting = new Map<GameId, Promise<void>>()

async function applyCorrections(gameId: GameId, data: PullData) {
  const cfg = getGame(gameId)?.pulls
  if (!cfg) return
  const load = () =>
    Promise.all([db.banners.where('gameId').equals(gameId).toArray(), db.pulls.where('gameId').equals(gameId).toArray()]).then(([runs, pulls]) =>
      correctedRuns(cfg, data, runs, pulls),
    )
  if (!(await load()).length) return
  await createSnapshot('Before correcting banner lists')
  // Read again inside the transaction, so a change made meanwhile isn't overwritten.
  await db.transaction('rw', db.banners, db.pulls, async () => {
    const updatedAt = new Date().toISOString()
    await db.banners.bulkPut((await load()).map((r) => ({ ...r, updatedAt })))
  })
}

/** The game's built-in banner and item lists (loaded on demand; null if the game has none). */
export function usePullData(gameId: GameId): PullData | null | undefined {
  const [data, setData] = useState<{ id: GameId; data: PullData | null } | null>(null)
  useEffect(() => {
    let live = true
    void loadPullData(gameId).then(async (d) => {
      if (d) await correctSavedRuns(gameId, d).catch((e) => console.error('Could not correct saved banners', e))
      if (live) setData({ id: gameId, data: d })
    })
    return () => {
      live = false
    }
  }, [gameId])
  return data?.id === gameId ? data.data : undefined
}

/** One slot of the open batch: a counted pull number, or the i-th free pull taken at pull number n. */
export interface Slot {
  n: number
  free?: number
}

export interface Session {
  runId: string
  /** The run as this session started it, for a new one: it's only saved once something is pulled on it. */
  draft?: Banner
  /** The batch opened by the last +1 / +10 (or free 10-pull). */
  slots: Slot[]
  /** How many pulls the last batch added to the count (0 for free pulls), for undo. */
  added: number
  startedAt: string
  /** How many times something was logged (a batch, a spark purchase), less what was undone. Missing in sessions from before this was kept. */
  logged?: number
  /** Search offers every item in the game, not just what the banner can give. Off for each new session. */
  anyItem?: boolean
  /** Pull session over: show the check-your-tags reminder. */
  done?: boolean
}

/** The kept session to go on with when the page opens. None if nothing was pulled in it: then it's back to picking a banner. */
export function keptSession(saved: string | null): Session | null {
  try {
    const s = JSON.parse(saved ?? 'null') as Session | null
    return s?.logged === 0 ? null : s
  } catch {
    return null
  }
}

/** The live session for a game, kept for the browser tab so switching pages doesn't lose it once something is pulled. */
export function useSession(gameId: GameId): [Session | null, (s: Session | null) => void] {
  const key = `pull-session:${gameId}`
  const [s, setS] = useState<Session | null>(() => keptSession(sessionStorage.getItem(key)))
  const set = (next: Session | null) => {
    setS(next)
    if (next) sessionStorage.setItem(key, JSON.stringify(next))
    else sessionStorage.removeItem(key)
  }
  return [s, set]
}

/**
 * The run to pull on for a banner: the one already logged, or a new one (not saved yet: the first pull does that).
 * Also a new one when another banner that shares its pity was pulled on in between.
 */
export function startRun(game: GameConfig, cfg: PullConfig, choice: BannerChoice, runs: Banner[], pulls: Pull[]): { run: Banner; isNew: boolean } {
  const { last, goesOn } = pickUp(cfg, choice, runs, pulls, todayISO(), Date.now())
  if (last && goesOn) return { run: last, isNew: false }
  const now = new Date().toISOString()
  const standard = isStandard(bannerType(cfg, choice.type))
  const run: Banner = {
    ...newRun(cfg, choice, runs, pulls, todayISO(), Date.now()),
    ...(standard ? { startDate: todayISO() } : {}),
    id: newId(),
    gameId: game.id,
    createdAt: now,
    updatedAt: now,
  }
  return { run, isNew: true }
}

