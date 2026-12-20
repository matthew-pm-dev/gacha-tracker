import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useSyncExternalStore } from 'react'
import { resolveItems, type ResolvedItem } from '../calc/items'
import { db } from '../db/db'
import { useGameSettings } from '../db/settings'
import type { Purchase } from '../db/types'
import type { GameConfig, GameId } from '../games/types'
import { todayISO } from '../lib/dates'

function onReturn(check: () => void): () => void {
  document.addEventListener('visibilitychange', check)
  window.addEventListener('focus', check)
  return () => {
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('focus', check)
  }
}

/** Today's date, checked again when the user comes back to the tab (it may have been open overnight). */
export function useToday(): string {
  return useSyncExternalStore(onReturn, todayISO)
}

export function usePurchases(gameId: GameId): Purchase[] | undefined {
  return useLiveQuery(() => db.purchases.where('gameId').equals(gameId).toArray(), [gameId])
}

export function useItems(game: GameConfig): ResolvedItem[] {
  const settings = useGameSettings(game.id)
  const custom = useLiveQuery(() => db.customItems.where('gameId').equals(game.id).toArray(), [game.id])
  return useMemo(() => resolveItems(game, custom ?? [], settings), [game, custom, settings])
}
