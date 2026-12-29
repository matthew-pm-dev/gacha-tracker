import type { CSSProperties } from 'react'
import { cardArt } from '../games/cardart'
import type { GameId } from '../games/types'

/** Class and style that put a banner's art behind an element (`.art` in index.css); without art, it stays plain. */
export function withArt(className: string, art: string | undefined, weaponArt = false): { className: string; style?: CSSProperties } {
  if (!art) return { className }
  return { className: `${className} art${weaponArt ? ' weapon-art' : ''}`, style: { '--art': `url("${art}")` } as CSSProperties }
}

/** Class and style of a game's card on the Overview, with its art behind it unless that's switched off (`.game-card.art` in index.css). The card needs a `CardArt` in it, which draws it. */
export function gameCard(gameId: GameId, on: boolean): { className: string; style?: CSSProperties } {
  const art = on ? cardArt(gameId) : undefined
  const { className, style } = withArt('game-card', art?.url)
  return { className, style: art && ({ ...style, '--art-focus': art.focus } as CSSProperties) }
}
