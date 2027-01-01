// What the reader (ui/gearReader.ts) needs to know about how one game shows a piece of gear. Everything about that screen
// belongs here: the reader never asks which game it is, and a panel never uses another game's.
import type { Substat } from '../../../calc/gear'
import type { Ink } from '../../../calc/gearscreen'
import type { Box } from '../../../calc/recruitscreen'
import type { GearConfig, GearSet } from '../types'

/** A part of the window, as parts of its width and height. */
export interface Part {
  x: number
  y: number
  w: number
  h: number
}

export type Picture = Pick<ImageData, 'data' | 'width' | 'height'>

/** Where a piece is in the picture of the panel. */
export interface PieceAt {
  /** The height everything else is measured from: a longer name moves it. */
  y: number
  rarity: number
  /** Size of the window compared with FULL_HEIGHT. */
  scale: number
}

/** One look at a piece, and the ways to read from it. */
export interface PanelLook {
  cfg: GearConfig
  at: PieceAt
  /** The panel, for what isn't text. */
  picture: Picture
  /** One line in the picture of the panel. */
  read: (box: Box, ink?: Ink) => Promise<string>
  /** Lines in another part of the window, as it is now. Without `lines`, the part is one line. Null when there's no picture. */
  readPart: (part: Part, ink?: Ink, lines?: Box[]) => Promise<string[] | null>
}

/** Answers are null while something isn't clear: the reader asks again, with more pictures combined. */
export interface GearPanel {
  /** What the reader keeps looking at. */
  part: Part
  /** The word that says whether the character on screen wears the piece (`wearButton` in the settings). */
  button: Part
  buttonInk: Ink
  /** The piece in view. Null when this isn't the panel. */
  find: (picture: Picture, scale: number) => Omit<PieceAt, 'scale'> | null
  /** Whether it was replaced by another one at the same place. */
  replaced: (before: Picture, now: Picture, at: PieceAt) => boolean
  /** One answer per substat, in the game's order. `only`: which ones to read, the others can be null. */
  substats: (look: PanelLook, only?: boolean[]) => Promise<Substat | null>[]
  slot: (look: PanelLook) => Promise<string | null>
  level: (look: PanelLook) => Promise<number | null>
  /** Which piece it is, going by the list, and its name as read. */
  name: (look: PanelLook, sets: GearSet[]) => Promise<{ piece: { set: string; slot: string; name: string } | null; text: string }>
  /** Name and value of the main stat, as read. */
  main: (look: PanelLook) => Promise<[string, string]>
  /** The set's name as shown, for a piece that isn't in the list. */
  setName: (look: PanelLook) => Promise<string | null>
  /** Whoever wears it. Empty for nobody, or when it couldn't be read. Null when this game doesn't say, so there's nothing to wait for. */
  wornBy: (look: PanelLook) => Promise<string | null>
  /** Which substats the game recommends for the character on screen. */
  recommended: (picture: Picture, at: PieceAt) => (boolean | null)[]
}
