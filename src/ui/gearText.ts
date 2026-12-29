import type { CSSProperties } from 'react'
import type { PieceFacts } from '../calc/loadouts'
import type { Adaptive, GearCharacter, GearConfig, GearSet } from '../games/gear/types'
import type { GameId } from '../games/types'
import type { GearState, SeenPiece } from './gearReader'

/** What the pictures and names of a game's gear come from. */
export interface GearGame {
  gameId: GameId
  cfg: GearConfig
  sets: GearSet[]
  characters: GearCharacter[]
  /** On one character's page: the substats the game recommends for them. */
  recommended?: Record<string, boolean>
  /** And the element whose builds are open, if they can change theirs. */
  element?: string
}

/** Someone on the roster. A name the game's list doesn't have is just a name. */
export type RosterCharacter = Pick<GearCharacter, 'name'> & Partial<GearCharacter> & {
  /** They can change their element; `element` is the one to show them with. */
  adaptive?: Adaptive
  /** Who the player chose to be: the name of the picture. */
  look?: string
}

/** For the colors of a character's element. */
export const elementStyle = (c: RosterCharacter) => (c.element ? ({ '--el': `var(--el-${c.element.toLowerCase()})` } as CSSProperties) : undefined)

export const pieceName = (game: GearGame, p: Pick<PieceFacts, 'set' | 'slot'>) => game.sets.find((s) => s.name === p.set)?.pieces[p.slot] ?? p.set

export interface GearMessage {
  title: string
  text: string
  look?: 'match' | 'miss' | 'warn'
  /** For the overlay, which has little room: only what the title and the slots don't say. Without it, `text` when it's a warning. */
  short?: string
}

/** What to say about a piece that couldn't be read or can't be saved. Null when it's fine so far. */
export function readingProblem(s: GearState): GearMessage | null {
  if (s.kind !== 'answered') return null
  if (s.piece.answer === 'gave up')
    return { title: "Can't read it", text: s.late ? 'It was gone too quickly. Go back to it.' : 'Something may be covering it. Click another piece, then this one again.', look: 'warn' }
  if (s.piece.answer === 'not maxed') return { title: 'Not maxed', text: `This one is +${s.piece.level}. Only fully leveled artifacts can be saved.`, look: 'warn' }
  return null
}

/** The piece that was read, or what isn't certain about it. */
export function pieceRead(p: SeenPiece): { piece: PieceFacts } | { problem: GearMessage } {
  const d = p.details!
  if (d.piece && d.main && d.checked)
    return { piece: { slot: d.piece.slot, set: d.piece.set, main: d.main, stars: p.stars, substats: p.lines.filter((l) => l !== null) } }
  const what = [!d.piece && 'its name', !d.main && 'its main stat', !d.checked && 'its substats'].filter(Boolean).join(' and ')
  return { problem: { title: 'Not certain', text: `Couldn't be sure of ${what}. Go to another one and back to try again.`, look: 'warn' } }
}
