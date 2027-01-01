import type { ReactNode } from 'react'
import type { GearPiece } from '../db/types'
import { PlaceholderIcon, SetIcon, StatLine } from './GearPieces'
import { isKnown, type GearGame } from './gearText'
import type { Picking } from './usePicking'

/** An artifact in a list to select some from. `children`: small text under it. */
export function ArtifactRow({ game, piece, picking, children }: { game: GearGame; piece: GearPiece; picking: Picking; children: ReactNode }) {
  return (
    <div className="unknown-artifact">
      <button type="button" className="pick-artifact" aria-pressed={picking.has(piece.id)} onClick={(e) => picking.click(piece.id, e.shiftKey)}>
        {isKnown(game, piece.set) ? <SetIcon game={game} set={piece.set} slot={piece.slot} /> : <PlaceholderIcon game={game} style="plain" slot={piece.slot} />}
        <StatLine game={game} piece={piece} />
        {piece.beta && <span className="beta-tag">Beta</span>}
      </button>
      <small className="artifact-owners">{children}</small>
    </div>
  )
}
