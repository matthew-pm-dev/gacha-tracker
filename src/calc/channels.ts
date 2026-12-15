import type { Purchase } from '../db/types'
import type { Channel, GameConfig } from '../games/types'
import type { CurrencyCode } from '../lib/money'
import { normalizeName } from './items'

/** A third-party site the user saved from "Other". Shared by all games. */
export interface CustomChannel {
  id: string
  name: string
  defaultCurrency: CurrencyCode
  /** Removed from the dropdown; kept so old purchases still show its name. */
  hidden?: boolean
}

export const OTHER = 'other'

/** Channels for the dropdown: the game's own, then the user's saved ones, then "Other" last. */
export function channelList(game: GameConfig, custom: CustomChannel[], keepId?: string): Channel[] {
  const own = game.channels.filter((c) => c.id !== OTHER)
  const saved = custom
    .filter((c) => !c.hidden || c.id === keepId)
    .map((c) => ({ id: c.id, name: c.name, defaultCurrency: c.defaultCurrency }))
  const other = game.channels.find((c) => c.id === OTHER)
  return [...own, ...saved, ...(other ? [other] : [])]
}

/**
 * Key used to group purchases by channel. Unsaved "Other" purchases are grouped
 * by the source the user typed, so each site gets its own row.
 */
export function channelKey(p: Pick<Purchase, 'channelId' | 'otherSource' | 'paidWith'>): string {
  // Bought in game with a game currency (HI3 B-Chips): its own "channel".
  if (p.paidWith) return `${SPENT}:${p.paidWith}`
  return p.channelId === OTHER && p.otherSource ? `${OTHER}:${p.otherSource}` : p.channelId
}

const SPENT = 'spent'

/** Display name for a channel key (see channelKey). */
export function channelLabel(game: GameConfig, custom: CustomChannel[], key: string): string {
  if (key.startsWith(`${OTHER}:`)) return key.slice(OTHER.length + 1)
  if (key.startsWith(`${SPENT}:`)) {
    const id = key.slice(SPENT.length + 1)
    return `Spent ${game.currencies.find((c) => c.id === id)?.name ?? id}s in game`
  }
  return game.channels.find((c) => c.id === key)?.name ?? custom.find((c) => c.id === key)?.name ?? key
}

/** A channel already in the list whose name matches what the user typed under "Other". */
export function findChannelByName(channels: Channel[], name: string): Channel | undefined {
  const n = normalizeName(name)
  if (!n) return undefined
  return channels.find((c) => c.id !== OTHER && normalizeName(c.name) === n)
}
