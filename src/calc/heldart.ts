/** A card, as its art was last fitted to it (pixels). */
export interface ArtFit {
  width: number
  height: number
}

/** A card this much shorter than its art was fitted for gets it fitted again: cropped further, the subject sinks to the bottom. */
const CATCH_UP = 0.75
/** Less than this (pixels) isn't a card changing width, only rounding. */
const SAME_WIDTH = 2

/**
 * What the art behind a card is fitted to when the card is now `card`. A card that gets shorter (an event ticked off)
 * keeps its art as it was, cropped at the bottom, until it's a lot shorter; `ease` says to resize it smoothly then.
 */
export function fitArt(was: ArtFit | null, card: ArtFit): { fit: ArtFit; ease: boolean } {
  if (!was || card.height >= was.height || Math.abs(card.width - was.width) > SAME_WIDTH) return { fit: card, ease: false }
  if (card.height < was.height * CATCH_UP) return { fit: card, ease: true }
  return { fit: was, ease: false }
}
