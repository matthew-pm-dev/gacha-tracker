import type { GameId } from '../types'
import { gearArtKey } from './artkey'

// Pictures of characters, their namecards and profile art, pieces and icons, saved by scripts/gear/update.ts. The file name says what it's of.
const files = import.meta.glob<string>('../../assets/gear/*/*/*.webp', { eager: true, query: '?url&no-inline', import: 'default' })

/** Undefined when there's no picture (yet). Characters who aren't out have one from their announcement, in a folder of its own. */
export const gearArt = (gameId: GameId, kind: 'characters' | 'sides' | 'cards' | 'profiles' | 'pieces' | 'icons', name: string): string | undefined => {
  const file = (folder: string) => files[`../../assets/gear/${gameId}/${folder}/${gearArtKey(name)}.webp`]
  return file(kind) ?? (kind === 'characters' ? file('upcoming') : undefined)
}
