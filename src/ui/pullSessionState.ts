import { useEffect, useState } from 'react'
import { bannerType } from '../calc/pulls'
import { findRun, newRun, type BannerChoice } from '../calc/session'
import { db } from '../db/db'
import type { Banner, Pull } from '../db/types'
import { loadPullData, type PullData } from '../games/pulldata'
import type { GameConfig, GameId, PullConfig } from '../games/types'
import { todayISO } from '../lib/dates'
import { newId } from '../lib/id'

// State for live pull logging: the game's built-in lists, the open session, starting a run.

/** The game's built-in banner and item lists (loaded on demand; null if the game has none). */
export function usePullData(gameId: GameId): PullData | null | undefined {
  const [data, setData] = useState<{ id: GameId; data: PullData | null } | null>(null)
  useEffect(() => {
    let live = true
    void loadPullData(gameId).then((d) => {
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
  /** The batch opened by the last +1 / +10 (or free 10-pull). */
  slots: Slot[]
  /** How many pulls the last batch added to the count (0 for free pulls), for undo. */
  added: number
  startedAt: string
  /** Pull session over: show the check-your-tags reminder. */
  done?: boolean
}

/** The live session for a game, kept for the browser tab so switching pages doesn't lose it. */
export function useSession(gameId: GameId): [Session | null, (s: Session | null) => void] {
  const key = `pull-session:${gameId}`
  const [s, setS] = useState<Session | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? 'null') as Session | null
    } catch {
      return null
    }
  })
  const set = (next: Session | null) => {
    setS(next)
    if (next) sessionStorage.setItem(key, JSON.stringify(next))
    else sessionStorage.removeItem(key)
  }
  return [s, set]
}

/** Start or continue a run on a banner; returns its id. */
export async function startRun(game: GameConfig, cfg: PullConfig, choice: BannerChoice, runs: Banner[], pulls: Pull[]): Promise<string> {
  const existing = findRun(cfg, runs, choice)
  if (existing) return existing.id
  const now = new Date().toISOString()
  const standard = bannerType(cfg, choice.type)?.rateUp == null
  const run: Banner = {
    ...newRun(cfg, choice, runs, pulls),
    ...(standard ? { startDate: todayISO() } : {}),
    id: newId(),
    gameId: game.id,
    createdAt: now,
    updatedAt: now,
  }
  await db.banners.add(run)
  return run.id
}

