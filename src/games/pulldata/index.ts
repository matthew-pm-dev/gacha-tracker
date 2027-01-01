import type { GameId } from '../types'
import type { PullData } from './types'

// Built-in banner and item lists, loaded only when a pull page needs them (they're large).
const loaders: Partial<Record<GameId, () => Promise<{ default: PullData }>>> = {
  genshin: () => import('./genshin'),
  hsr: () => import('./hsr'),
  zzz: () => import('./zzz'),
  endfield: () => import('./endfield'),
  hi3: () => import('./hi3'),
  arknights: () => import('./arknights'),
}

export async function loadPullData(gameId: GameId): Promise<PullData | null> {
  const load = loaders[gameId]
  return load ? (await load()).default : null
}

export type { BannerTimes, DataBanner, EndNote, PullData } from './types'
