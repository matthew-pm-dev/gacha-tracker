import type { CSSProperties } from 'react'
import type { UnknownPiece } from '../calc/customsets'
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
  /** Beta mode is on (calc/beta.ts). */
  beta?: boolean
}

/** For the start of a sentence. */
export const capital = (word: string) => word[0].toUpperCase() + word.slice(1)

/** As many columns as the game has slots, for the rows of pieces in index.css. */
export const slotColumns = (cfg: GearConfig) => ({ '--gear-slots': cfg.slots.length }) as CSSProperties

/** For those rows: with many slots, a piece's stats are always below its picture. */
export const pieceRow = (cfg: GearConfig) => (cfg.slots.length > 5 ? 'piece-row many-slots' : 'piece-row')

/** A slot in the middle of a sentence: "the Goblet of Eonothem", but just "disc 4". */
export function theSlot(cfg: GearConfig, id: string | null, article = 'the'): string {
  const label = cfg.slots.find((s) => s.id === id)?.label
  return label && cfg.numbered ? label.toLowerCase() : `${article} ${label ?? 'slot'}`
}

/** "1 artifact", "3 artifacts". */
export const countPieces = ({ words }: GearConfig, n: number) => `${n} ${n === 1 ? words.piece : words.pieces}`

/** Someone on the roster. A name the game's list doesn't have is just a name. */
export type RosterCharacter = Pick<GearCharacter, 'name'> & Partial<GearCharacter> & {
  /** They can change their element; `element` is the one to show them with. */
  adaptive?: Adaptive
  /** Who the player chose to be: the name of the picture. */
  look?: string
}

/** For the colors of a character's element. */
export const elementStyle = (c: RosterCharacter) => (c.element ? ({ '--el': `var(--el-${c.element.toLowerCase()})` } as CSSProperties) : undefined)

/** The color of a set's art, so a single piece of it stands out a little. Only games with a look of their own use it. */
export const offColor = (game: Pick<GearGame, 'sets'>, set: string) => ({ '--off': game.sets.find((s) => s.name === set)?.color }) as CSSProperties

/**
 * Whether there's such a set. The player can delete one of their own and keep its artifacts: those can't be equipped or
 * used for other builds until they're moved to a set. They keep the old name only to find that set later.
 */
export const isKnown = (game: Pick<GearGame, 'sets'>, set: string) => game.sets.some((s) => s.name === set)
/** Whether an artifact can be equipped and used for other builds: not with an unknown set, and one from the beta only in beta mode. */
export const canUse = (game: Pick<GearGame, 'sets' | 'beta'>, p: Pick<PieceFacts, 'set' | 'beta'>) => isKnown(game, p.set) && (!p.beta || !!game.beta)
export const setName = (game: Pick<GearGame, 'sets'>, set: string) => (isKnown(game, set) ? set : 'Unknown set')

export function pieceName(game: Pick<GearGame, 'sets' | 'cfg'>, p: Pick<PieceFacts, 'set' | 'slot'>) {
  const set = game.sets.find((s) => s.name === p.set)
  // With the slot, as the game writes it.
  if (set && game.cfg.numbered) return `${set.name} [${p.slot}]`
  return set ? (set.pieces[p.slot] ?? set.name) : `Unknown ${game.cfg.words.piece}`
}

export interface GearMessage {
  title: string
  text: string
  look?: 'match' | 'miss' | 'warn'
  /** For the overlay, which has little room: only what the title and the slots don't say. Without it, `text` when it's a warning. */
  short?: string
}

/** What to say about a piece that couldn't be read or can't be saved. Null when it's fine so far. */
export function readingProblem(cfg: GearConfig, s: GearState): GearMessage | null {
  if (s.kind !== 'answered') return null
  if (s.piece.answer === 'gave up')
    return { title: "Can't read it", text: s.late ? 'It was gone too quickly. Go back to it.' : `Something may be covering it. Click another ${cfg.words.piece}, then this one again.`, look: 'warn' }
  if (s.piece.answer === 'not maxed' && cfg.numbered && s.piece.stars && !cfg.maxLevel[s.piece.stars])
    return { title: `Only ${Object.keys(cfg.maxLevel).map((r) => cfg.rarityLabel(Number(r))).join(' and ')} ${cfg.words.pieces}`, text: `This one is ${cfg.rarityLabel(s.piece.stars)}. Those can't be saved.`, look: 'warn' }
  if (s.piece.answer === 'not maxed') return { title: 'Not maxed', text: `This one is ${cfg.levelLabel(s.piece.level ?? 0)}. Only fully leveled ${cfg.words.pieces} can be saved.`, look: 'warn' }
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

/** For adding it to a custom set: a piece that was read fine, only the app doesn't have its name. */
export function unknownPiece({ details: d, slot }: SeenPiece): UnknownPiece | null {
  return d?.unknown && d.checked && slot ? { slot, name: d.unknown.name, set: d.unknown.set ?? undefined, sure: d.unknown.sure } : null
}

export const unknownMessage = ({ name }: UnknownPiece): GearMessage => ({
  title: 'Not in the app yet',
  text: `The app doesn't know “${name}”. If it was read right, add it to a custom set.`,
  look: 'warn',
  short: "The app doesn't know this one.",
})

export const setSaved = ({ words }: GearConfig): GearMessage => ({ title: 'Set saved', text: `Reading the ${words.piece} again. If nothing happens, click another one and then this one.`, short: `Reading the ${words.piece} again.` })

/** Beta teams only open in beta mode. */
export const canOpen = (game: GearGame, t: { beta?: boolean }) => !!game.beta || !t.beta
