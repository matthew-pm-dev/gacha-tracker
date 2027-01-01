import { useState } from 'react'
import { placeFor, type UnknownPiece } from '../calc/customsets'
import { fillCustomSet } from '../db/customsets'
import { useGlobalSetting } from '../db/settings'
import { sounds } from '../lib/sounds'
import type { SeenPiece } from './gearReader'
import { setSaved, unknownMessage, unknownPiece, type GearGame, type GearMessage } from './gearText'

/**
 * For pieces the app doesn't know, while reading them to keep. One of a custom set gets its name added to that by itself,
 * and is then read again. For others, the player can add it, on the page or in the overlay (`floating`). `say`: shows a
 * message.
 */
export function useUnknownPiece(game: GearGame, floating: HTMLElement | null, say: (m: GearMessage) => void) {
  const advanced = useGlobalSetting('advanced')
  /** The one open in the game, and the one being added. */
  const [unknown, setUnknown] = useState<UnknownPiece | null>(null)
  const [adding, setAdding] = useState<{ found: UnknownPiece; place: 'page' | 'overlay' } | null>(null)
  // The overlay was closed with the form in it.
  if (adding?.place === 'overlay' && !floating) setAdding(null)
  return {
    unknown,
    adding,
    add: (place: 'page' | 'overlay') => setAdding(unknown && { found: unknown, place }),
    clear: () => setUnknown(null),
    /** Call it with a piece that was read. True when it's one of these, and everything is said about it. */
    take(p: SeenPiece): boolean {
      setUnknown(null)
      const found = advanced && !game.cfg.noAdvanced ? unknownPiece(p) : null
      if (!found) return false
      const place = placeFor(game.sets, found)
      if (place.kind === 'known') return false
      if (place.kind === 'fill') {
        void fillCustomSet(game.gameId, place.set.id, found)
        say({ title: `New in ${place.set.name}`, text: `Adding “${found.name}” to your set.` })
        return true
      }
      setUnknown(found)
      sounds.problem()
      say(unknownMessage(found))
      return true
    },
    close(saved: boolean) {
      setAdding(null)
      if (!saved) return
      setUnknown(null)
      say(setSaved(game.cfg))
    },
  }
}

export type UnknownPieces = ReturnType<typeof useUnknownPiece>
