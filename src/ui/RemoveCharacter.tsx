import { useRef, type ReactNode } from 'react'
import { createSnapshot } from '../db/backup'
import { removeFromRoster } from '../db/loadouts'
import type { Loadout } from '../db/types'
import type { GameId } from '../games/types'

/** Takes a character off the tab with all their builds, after asking. `children`: other rare things, beside its link. */
export function RemoveCharacter({ gameId, character, builds, onRemoved, children }: { gameId: GameId; character: string; builds: Loadout[]; onRemoved: () => void; children?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const remove = async () => {
    if (builds.length) await createSnapshot(`Before removing ${character}`)
    await removeFromRoster(gameId, character, builds)
    onRemoved()
  }
  return (
    <>
      <p className="remove-character">
        {children}
        <button type="button" className="link" onClick={() => (builds.length ? dialog.current?.showModal() : void remove())}>
          Remove {character}
          {builds.length > 0 && '…'}
        </button>
      </p>
      <dialog ref={dialog} className="name-build">
        <div className="purchase-form">
          <h2>Remove {character}?</h2>
          <p>
            This also deletes {builds.length === 1 ? 'their build' : `all ${builds.length} of their builds`}: {builds.map((b) => (b.element ? `${b.name} (${b.element})` : b.name)).join(', ')}. Nothing changes in the game.
          </p>
          <p className="hint">Changed your mind later? There's a restore point from just before in Backups & settings, for a while.</p>
          <div className="recruit-actions">
            <button type="button" className="danger" onClick={() => void remove()}>
              Remove
            </button>
            <button type="button" autoFocus onClick={() => dialog.current?.close()}>
              Cancel
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
