import { bannerArtKey, itemArtKey } from './bannerartkey'
import type { GameId } from './types'

// Banner art shown behind the cards: small copies in src/assets/banners/, made by
// scripts/art/banner-art.py. The file name says which banner or item it's for, so there's no list to keep.

const files = import.meta.glob<string>('../assets/banners/*/*.webp', { eager: true, query: '?url', import: 'default' })

export function bannerArt(gameId: GameId, b: Parameters<typeof bannerArtKey>[0]): string | undefined {
  const file = (key: string) => files[`../assets/banners/${gameId}/${key}.webp`]
  return file(bannerArtKey(b)) ?? (b.featured.length ? file(itemArtKey(b.featured[0])) : undefined)
}

/** Every art file, as "game/key". */
export const artFiles = () => Object.keys(files).map((f) => f.replace('../assets/banners/', '').replace('.webp', ''))
