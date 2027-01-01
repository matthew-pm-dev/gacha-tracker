import { ownerOf } from '../calc/loadouts'
import type { Loadout } from '../db/types'
import type { GearConfig } from '../games/gear/types'

const SHOWN = 3

/** `what`: one artifact's name, or how many. Why artifacts weren't tagged as beta: these live builds have them. Taking one out needs beta mode off, because it would only change a beta copy. */
export function staysLive({ words }: Pick<GearConfig, 'words'>, what: string | number, live: Loadout[]) {
  const names = live.slice(0, SHOWN).map((l) => `${ownerOf(l)}: ${l.name}`).join(', ')
  const more = live.length > SHOWN ? ` and ${live.length - SHOWN} more` : ''
  const single = typeof what === 'string' || what === 1
  const stays = typeof what === 'string' ? `“${what}” stays live. It's` : single ? `1 ${words.piece} stays live. It's` : `${what} ${words.pieces} stay live. They're`
  const one = live.length === 1
  return `${stays} in ${one ? 'a live build' : 'live builds'}: ${names}${more}. Tag ${one ? 'that build' : 'those builds'} as beta first, or turn beta mode off and take ${single ? 'it' : 'them'} out.`
}
