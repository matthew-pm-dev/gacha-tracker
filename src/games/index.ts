import { genshin } from './genshin'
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
  placeholder('hsr', 'Honkai: Star Rail', 'HSR'),
  placeholder('hi3', 'Honkai Impact 3rd', 'HI3'),
  placeholder('endfield', 'Arknights: Endfield', 'Endfield'),
  placeholder('arknights', 'Arknights', 'Arknights'),
]

export function getGame(id: string | undefined): GameConfig | undefined {
  return GAMES.find((g) => g.id === id)
}
