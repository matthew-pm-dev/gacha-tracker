import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { resolveItems, type ResolvedItem } from '../calc/items'
import { db } from '../db/db'
import { useGameSettings } from '../db/settings'
import type { Purchase } from '../db/types'
import type { GameConfig, GameId } from '../games/types'

export function usePurchases(gameId: GameId): Purchase[] | undefined {
  return useLiveQuery(() => db.purchases.where('gameId').equals(gameId).toArray(), [gameId])
}

export function useItems(game: GameConfig): ResolvedItem[] {
  const settings = useGameSettings(game.id)
  const custom = useLiveQuery(() => db.customItems.where('gameId').equals(game.id).toArray(), [game.id])
  return useMemo(() => resolveItems(game, custom ?? [], settings), [game, custom, settings])
}
