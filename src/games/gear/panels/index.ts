// Loaded with the Loadouts tab, not with the site.
import type { GameId } from '../../types'
import { genshinPanel } from './genshin'
import type { GearPanel } from './types'

export const gearPanels: Partial<Record<GameId, GearPanel>> = { genshin: genshinPanel }
