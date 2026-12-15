import { endfield } from './endfield'
import { arknights } from './arknights'
import { genshin } from './genshin'
import { hi3 } from './hi3'
import { hsr } from './hsr'
import type { GameConfig } from './types'
import { zzz } from './zzz'

export const GAMES: GameConfig[] = [
  zzz,
  genshin,
  hsr,
  hi3,
  endfield,
  arknights,
]

export function getGame(id: string | undefined): GameConfig | undefined {
  return GAMES.find((g) => g.id === id)
}
