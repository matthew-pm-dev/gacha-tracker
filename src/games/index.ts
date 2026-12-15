import { genshin } from './genshin'
import { hi3 } from './hi3'
import { hsr } from './hsr'
import type { GameConfig, GameId } from './types'
import { zzz } from './zzz'

function placeholder(id: GameId, name: string, shortName: string): GameConfig {
  return {
    id,
    name,
    shortName,
    available: false,
    primaryCurrency: '',
    currencies: [],
    pullCost: 1,
    pullName: '',
    channels: [],
    catalog: [],
  }
}

export const GAMES: GameConfig[] = [
  zzz,
  genshin,
  hsr,
  hi3,
  placeholder('endfield', 'Arknights: Endfield', 'Endfield'),
  placeholder('arknights', 'Arknights', 'Arknights'),
]

export function getGame(id: string | undefined): GameConfig | undefined {
  return GAMES.find((g) => g.id === id)
}
