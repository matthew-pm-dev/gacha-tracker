import type { GameConfig } from './types'

// The addresses keep the tabs' old names (Pull savings, Pull tracker, Purchases), so bookmarks still work.
export type TabId = 'summary' | 'pulls' | 'pull-history' | 'history' | 'events' | 'prices'

export interface GameTab {
  id: TabId
  label: string
  /** Has an icon under the game's name in the sidebar. */
  quick?: boolean
}

/** The tabs a game has, in the order they are shown. */
export function gameTabs(game: Pick<GameConfig, 'available' | 'bank' | 'pulls' | 'events'>): GameTab[] {
  if (!game.available) return []
  const tabs: (GameTab | false)[] = [
    { id: 'summary', label: 'Summary', quick: true },
    !!game.bank && { id: 'pulls', label: 'Pull savings', quick: true },
    !!game.pulls && { id: 'pull-history', label: 'Pull tracker', quick: true },
    { id: 'history', label: 'Purchases' },
    !!game.events && { id: 'events', label: 'Events', quick: true },
    { id: 'prices', label: 'Prices & settings' },
  ]
  return tabs.filter((t) => t !== false)
}

/** A game's address on the given tab, or on Summary if it doesn't have that tab. */
export function gamePath(game: Pick<GameConfig, 'id' | 'available' | 'bank' | 'pulls' | 'events'>, tab?: string): string {
  const base = `/game/${game.id}`
  return tab && tab !== 'summary' && gameTabs(game).some((t) => t.id === tab) ? `${base}/${tab}` : base
}
