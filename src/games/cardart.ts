import type { GameId } from './types'

// Art behind the Overview's cards, one picture per game: src/assets/overview/<game>.webp, made by
// scripts/art/overview-art.py. A game without one gets a plain card.

const files = import.meta.glob<string>('../assets/overview/*.webp', { eager: true, query: '?url', import: 'default' })

/** Which part stays in view (CSS background-position): cards are cut differently in each view, and by how much is on them. */
const FOCUS: Partial<Record<GameId, string>> = {
  genshin: '47% 50%',
  hsr: '48% 50%',
  hi3: '50% 45%',
  endfield: '62% 50%',
  arknights: '58% 50%',
}

export function cardArt(gameId: GameId): { url: string; focus: string } | undefined {
  const url = files[`../assets/overview/${gameId}.webp`]
  return url ? { url, focus: FOCUS[gameId] ?? '50% 50%' } : undefined
}
