import { expect, it } from 'vitest'
import type { Loadout } from '../db/types'
import { staysLive } from './betaText'

const build = (name: string): Loadout => ({ id: name, gameId: 'genshin', character: 'Amber', name, pieces: {}, createdAt: '', updatedAt: '' })

it('says why artifacts stay live', () => {
  expect(staysLive(1, [build('One')])).toBe("This artifact stays live. It's in a live build: Amber: One. Tag that build as beta first, or turn beta mode off and take it out.")
  expect(staysLive(2, ['A', 'B', 'C', 'D'].map(build))).toBe("2 artifacts stay live. They're in live builds: Amber: A, Amber: B, Amber: C and 1 more. Tag those builds as beta first, or turn beta mode off and take them out.")
})
