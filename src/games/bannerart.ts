import type { GameId } from './types'

// Banner art shown behind the cards: small copies in src/assets/banners/, made by
// scripts/art/banner-art.py. The file name says which banner it's for, so there's no list to keep.

const files = import.meta.glob<string>('../assets/banners/*/*.webp', { eager: true, query: '?url', import: 'default' })

/** Art file name for a banner: type, start date and name, or just the type for the ones that never end. */
export function bannerArtKey(b: { type: string; startDate: string; name: string; featured: string[] }): string {
  if (!b.featured.length) return b.type
  const name = b.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return `${b.type}-${b.startDate}-${name.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
}

export function bannerArt(gameId: GameId, b: Parameters<typeof bannerArtKey>[0]): string | undefined {
  return files[`../assets/banners/${gameId}/${bannerArtKey(b)}.webp`]
}

/** Every art file, as "game/key". */
export const artFiles = () => Object.keys(files).map((f) => f.replace('../assets/banners/', '').replace('.webp', ''))
