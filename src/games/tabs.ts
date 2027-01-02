import type { GameConfig } from './types'

// The addresses keep the tabs' old names (Pull savings, Pull tracker, Purchases), so bookmarks still work.
export type TabId = 'summary' | 'pulls' | 'pull-history' | 'history' | 'events' | 'loadouts' | 'utilities' | 'prices'

export interface GameTab {
  id: TabId
  label: string
  /** Has an icon under the game's name in the sidebar. */
  quick?: boolean
}

/** The tabs a game has, in the order they are shown. */
export function gameTabs(game: Pick<GameConfig, 'available' | 'bank' | 'pulls' | 'events' | 'gear' | 'gearSoon' | 'utilities'>): GameTab[] {
  if (!game.available) return []
  const tabs: (GameTab | false)[] = [
    { id: 'summary', label: 'Summary', quick: true },
    !!game.bank && { id: 'pulls', label: 'Pull savings', quick: true },
    !!game.pulls && { id: 'pull-history', label: 'Pull tracker', quick: true },
    { id: 'history', label: 'Purchases' },
    !!game.events && { id: 'events', label: 'Events', quick: true },
    !!(game.gear ?? game.gearSoon) && { id: 'loadouts', label: 'Loadouts', quick: true },
    !!game.utilities && { id: 'utilities', label: 'Utilities', quick: true },
    { id: 'prices', label: 'Prices & settings' },
  ]
  return tabs.filter((t) => t !== false)
}

/** A game's address on the given tab, or on Summary if it doesn't have that tab. */
export function gamePath(game: Pick<GameConfig, 'id' | 'available' | 'bank' | 'pulls' | 'events' | 'gear' | 'gearSoon' | 'utilities'>, tab?: string): string {
  const base = `/game/${game.id}`
  return tab && tab !== 'summary' && gameTabs(game).some((t) => t.id === tab) ? `${base}/${tab}` : base
}

/** The Overview's views, each with the game tab it matches. The one that's open is in the address, so going back returns to it. */
export const OVERVIEW_VIEWS = [
  { id: 'spending', label: 'Spending', to: '/', tab: 'summary' },
  { id: 'events', label: 'Events', to: '/?view=events', tab: 'events' },
] as const satisfies readonly { id: string; label: string; to: string; tab: TabId }[]

/** The view that's open, from the part of the address after the "?". */
export function overviewView(search: string | URLSearchParams) {
  const id = new URLSearchParams(search).get('view')
  return OVERVIEW_VIEWS.find((v) => v.id === id) ?? OVERVIEW_VIEWS[0]
}

/** The Overview's address on the view that matches a game's tab, or on Spending if none does. */
export function overviewPath(tab?: string): string {
  return (OVERVIEW_VIEWS.find((v) => v.tab === tab) ?? OVERVIEW_VIEWS[0]).to
}
