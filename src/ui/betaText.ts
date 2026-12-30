import { ownerOf } from '../calc/loadouts'
import type { Loadout } from '../db/types'

const SHOWN = 3

/** Why artifacts weren't tagged as beta: these live builds have them. Taking one out needs beta mode off, because it would only change a beta copy. */
export function staysLive(count: number, live: Loadout[]) {
  const names = live.slice(0, SHOWN).map((l) => `${ownerOf(l)}: ${l.name}`).join(', ')
  const more = live.length > SHOWN ? ` and ${live.length - SHOWN} more` : ''
  const stays = count === 1 ? 'This artifact stays live. It' : `${count} artifacts stay live. They`
  const one = live.length === 1
  return `${stays}${count === 1 ? "'s" : "'re"} in ${one ? 'a live build' : 'live builds'}: ${names}${more}. Tag ${one ? 'that build' : 'those builds'} as beta first, or turn beta mode off and take ${count === 1 ? 'it' : 'them'} out.`
}
