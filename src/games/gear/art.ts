import type { GameId } from '../types'
import { gearArtKey } from './artkey'

// Pictures of characters, pieces and icons, saved by scripts/gear/update.ts. The file name says what it's of.
const files = import.meta.glob<string>('../../assets/gear/*/*/*.webp', { eager: true, query: '?url&no-inline', import: 'default' })

/** Undefined when there's no picture (yet). */
export const gearArt = (gameId: GameId, kind: 'characters' | 'pieces' | 'icons', name: string): string | undefined => files[`../../assets/gear/${gameId}/${kind}/${gearArtKey(name)}.webp`]
